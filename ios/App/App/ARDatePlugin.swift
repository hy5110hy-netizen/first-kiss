import Foundation
import UIKit
import Capacitor
import ARKit
import SceneKit

/// 후면 카메라 AR: 테이블 건너편 자리를 기억해 두고, 그 자리가 화면 어디에 보이는지 매 프레임 웹으로 보낸다.
/// 캐릭터는 투명한 웹 화면이 그린다. 지원 기기에서는 전면 카메라로 미소도 함께 읽는다.
/// 영상은 저장·전송하지 않고 좌표, 표정 수치, 평균 색만 기기 안에서 사용한다.
@objc(ARDatePlugin)
public class ARDatePlugin: CAPPlugin, CAPBridgedPlugin, ARSessionDelegate {
    public let identifier = "ARDatePlugin"
    public let jsName = "ARDate"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "place", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private struct Look {
        let opaque: Bool
        let color: UIColor?
        let scroll: UIColor?
    }

    private var arView: ARSCNView?
    private var look: Look?
    private var seat: ARAnchor?
    private var lastLight: TimeInterval = 0
    private var grid: [Double] = []

    /// 테이블 끝에서 몸까지, 테이블 면에서 눈까지의 거리 (m)
    private let seatBack: Float = 0.12
    private var eyeHeight: Float = 0.43

    // MARK: - 웹에서 부르는 함수

    @objc func info(_ call: CAPPluginCall) {
        call.resolve([
            "supported": ARWorldTrackingConfiguration.isSupported,
            "face": ARWorldTrackingConfiguration.supportsUserFaceTracking
        ])
    }

    @objc func start(_ call: CAPPluginCall) {
        guard ARWorldTrackingConfiguration.isSupported else {
            call.reject("이 기기는 AR을 지원하지 않습니다.", "UNSUPPORTED")
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                guard granted else {
                    call.reject("카메라 권한이 없습니다.", "DENIED")
                    return
                }
                self.run(call)
            }
        }
    }

    private func run(_ call: CAPPluginCall) {
        guard let web = bridge?.webView, let host = web.superview else {
            call.reject("화면을 준비하지 못했습니다.", "NO_VIEW")
            return
        }
        if arView == nil {
            let view = ARSCNView(frame: host.bounds)
            view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.isUserInteractionEnabled = false
            view.session.delegate = self
            host.insertSubview(view, belowSubview: web)
            arView = view
            look = Look(opaque: web.isOpaque, color: web.backgroundColor, scroll: web.scrollView.backgroundColor)
            web.isOpaque = false
            web.backgroundColor = .clear
            web.scrollView.backgroundColor = .clear
        }
        seat = nil
        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.horizontal]
        config.isLightEstimationEnabled = true
        let face = ARWorldTrackingConfiguration.supportsUserFaceTracking
        config.userFaceTrackingEnabled = face
        arView?.session.run(config, options: [.resetTracking, .removeExistingAnchors])
        UIApplication.shared.isIdleTimerDisabled = true
        call.resolve(["face": face])
    }

    /// 화면에서 누른 점을 테이블의 먼 쪽 끝으로 삼는다. force면 테이블을 못 찾아도 앞쪽에 앉힌다.
    @objc func place(_ call: CAPPluginCall) {
        let x = call.getDouble("x") ?? 0, y = call.getDouble("y") ?? 0
        let force = call.getBool("force") ?? false
        if let h = call.getDouble("eyeHeight") { eyeHeight = Float(max(0.2, min(0.9, h))) }
        DispatchQueue.main.async {
            guard let view = self.arView, let frame = view.session.currentFrame else {
                call.reject("AR이 아직 준비되지 않았습니다.", "NOT_READY")
                return
            }
            let cam = frame.camera.transform.columns.3
            let eye = simd_float3(cam.x, cam.y, cam.z)
            var edge: simd_float3?
            for target in [ARRaycastQuery.Target.existingPlaneGeometry, .estimatedPlane] where edge == nil {
                guard let query = view.raycastQuery(from: CGPoint(x: x, y: y), allowing: target, alignment: .horizontal) else { continue }
                for hit in view.session.raycast(query) {
                    let p = hit.worldTransform.columns.3
                    let flat = simd_length(simd_float2(p.x - eye.x, p.z - eye.z))
                    // 바닥이나 먼 가구 대신 손이 닿을 만한 높이와 거리의 면만 테이블로 본다.
                    if eye.y - p.y > 0.05 && eye.y - p.y < 0.75 && flat > 0.3 && flat < 2.2 {
                        edge = simd_float3(p.x, p.y, p.z)
                        break
                    }
                }
            }
            let found = edge != nil
            if edge == nil && force {
                let z = frame.camera.transform.columns.2
                let ahead = simd_float3(-z.x, 0, -z.z)
                let len = simd_length(ahead)
                if len > 0.1 { edge = eye + ahead / len * 0.8 + simd_float3(0, -0.4, 0) }
            }
            guard let point = edge else {
                call.reject("테이블을 찾지 못했습니다.", "NO_TABLE")
                return
            }
            var forward = simd_float3(point.x - eye.x, 0, point.z - eye.z)
            forward = simd_normalize(forward)
            let up = simd_float3(0, 1, 0)
            let right = simd_cross(forward, up)
            var m = matrix_identity_float4x4
            m.columns.0 = simd_float4(right, 0)
            m.columns.1 = simd_float4(up, 0)
            m.columns.2 = simd_float4(-forward, 0)
            m.columns.3 = simd_float4(point, 1)
            if let old = self.seat { view.session.remove(anchor: old) }
            let anchor = ARAnchor(name: "seat", transform: m)
            view.session.add(anchor: anchor)
            self.seat = anchor
            call.resolve(["table": found])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.arView?.session.pause()
            self.arView?.removeFromSuperview()
            self.arView = nil
            self.seat = nil
            if let web = self.bridge?.webView, let look = self.look {
                web.isOpaque = look.opaque
                web.backgroundColor = look.color
                web.scrollView.backgroundColor = look.scroll
            }
            self.look = nil
            UIApplication.shared.isIdleTimerDisabled = false
            call.resolve()
        }
    }

    // MARK: - 매 프레임

    public func session(_ session: ARSession, didUpdate frame: ARFrame) {
        guard let view = arView else { return }
        let size = view.bounds.size
        guard size.width > 0, size.height > 0 else { return }
        let orientation = view.window?.windowScene?.interfaceOrientation ?? .portrait
        var data: [String: Any] = ["time": frame.timestamp * 1000, "track": trackingName(frame.camera.trackingState)]

        if let id = seat?.identifier, let anchor = frame.anchors.first(where: { $0.identifier == id }) {
            if let pose = project(anchor.transform, frame.camera, orientation, size) { data["seat"] = pose }
        }
        if let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first {
            let b = face.blendShapes
            func v(_ k: ARFaceAnchor.BlendShapeLocation) -> Double { b[k]?.doubleValue ?? 0 }
            data["face"] = face.isTracked
            data["smile"] = (v(.mouthSmileLeft) + v(.mouthSmileRight)) / 2
        }
        if frame.timestamp - lastLight > 0.15 {
            lastLight = frame.timestamp
            grid = sample(frame, orientation, size)
            data["grid"] = grid
        }
        notifyListeners("frame", data: data)
    }

    private func project(_ m: simd_float4x4, _ camera: ARCamera, _ orientation: UIInterfaceOrientation, _ size: CGSize) -> [String: Any]? {
        func axis(_ c: simd_float4) -> simd_float3 { simd_float3(c.x, c.y, c.z) }
        let edge = axis(m.columns.3), right = axis(m.columns.0), up = simd_float3(0, 1, 0), forward = -axis(m.columns.2)
        let face = edge + forward * seatBack + up * eyeHeight
        let view = camera.transform.inverse
        func ahead(_ p: simd_float3) -> Bool { (view * simd_float4(p, 1)).z < -0.08 }
        func screen(_ p: simd_float3) -> CGPoint { camera.projectPoint(p, orientation: orientation, viewportSize: size) }
        let left = edge - right * 0.25, end = edge + right * 0.25
        guard ahead(face), ahead(left), ahead(end) else { return nil }
        let eye = axis(camera.transform.columns.3)
        let toFace = face - eye
        // 화면과 나란한 가로 방향으로 1m가 몇 포인트인지
        let side = simd_normalize(simd_cross(simd_normalize(toFace), up))
        let c = screen(face), a = screen(face - side * 0.1), b = screen(face + side * 0.1), low = screen(face - up * 0.1)
        let l = screen(left), r = screen(end)
        let flat = simd_normalize(simd_float3(toFace.x, 0, toFace.z))
        let angle = atan2(simd_dot(simd_cross(forward, flat), up), simd_dot(forward, flat)) * 180 / .pi
        return [
            "x": Double(c.x), "y": Double(c.y),
            "perMeter": Double(hypot(b.x - a.x, b.y - a.y)) * 5,
            "upPerMeter": Double(hypot(low.x - c.x, low.y - c.y)) * 10,
            "roll": Double(atan2(c.x - low.x, low.y - c.y)),
            "edge": [Double(l.x), Double(l.y), Double(r.x), Double(r.y)],
            "angle": Double(angle),
            "dist": Double(simd_length(toFace))
        ]
    }

    private func trackingName(_ state: ARCamera.TrackingState) -> String {
        switch state {
        case .normal: return "normal"
        case .notAvailable: return "none"
        case .limited(let reason):
            switch reason {
            case .initializing: return "starting"
            case .excessiveMotion: return "motion"
            case .insufficientFeatures: return "dark"
            case .relocalizing: return "relocalizing"
            @unknown default: return "limited"
            }
        }
    }

    /// 화면을 가로 3칸, 세로 4칸으로 나눈 평균 색 (0..1 RGB, 왼쪽 위부터)
    private func sample(_ frame: ARFrame, _ orientation: UIInterfaceOrientation, _ size: CGSize) -> [Double] {
        let buffer = frame.capturedImage
        guard CVPixelBufferGetPlaneCount(buffer) >= 2 else { return [] }
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let yBase = CVPixelBufferGetBaseAddressOfPlane(buffer, 0),
              let cBase = CVPixelBufferGetBaseAddressOfPlane(buffer, 1) else { return [] }
        let w = CVPixelBufferGetWidthOfPlane(buffer, 0), h = CVPixelBufferGetHeightOfPlane(buffer, 0)
        let cw = CVPixelBufferGetWidthOfPlane(buffer, 1), ch = CVPixelBufferGetHeightOfPlane(buffer, 1)
        let yRow = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0), cRow = CVPixelBufferGetBytesPerRowOfPlane(buffer, 1)
        let yp = yBase.assumingMemoryBound(to: UInt8.self), cp = cBase.assumingMemoryBound(to: UInt8.self)
        let toImage = frame.displayTransform(for: orientation, viewportSize: size).inverted()
        let n = 10
        var out: [Double] = []
        for row in 0..<4 {
            for col in 0..<3 {
                var r = 0.0, g = 0.0, b = 0.0
                for i in 0..<n {
                    for j in 0..<n {
                        let u = (Double(col) + (Double(i) + 0.5) / Double(n)) / 3
                        let v = (Double(row) + (Double(j) + 0.5) / Double(n)) / 4
                        let p = CGPoint(x: u, y: v).applying(toImage)
                        let px = max(0, min(0.9999, Double(p.x))), py = max(0, min(0.9999, Double(p.y)))
                        let y = Double(yp[Int(py * Double(h)) * yRow + Int(px * Double(w))]) / 255
                        let ci = Int(py * Double(ch)) * cRow + Int(px * Double(cw)) * 2
                        let cb = Double(cp[ci]) / 255 - 0.5, cr = Double(cp[ci + 1]) / 255 - 0.5
                        r += max(0, min(1, y + 1.402 * cr))
                        g += max(0, min(1, y - 0.344 * cb - 0.714 * cr))
                        b += max(0, min(1, y + 1.772 * cb))
                    }
                }
                let k = Double(n * n)
                out.append(contentsOf: [r / k, g / k, b / k])
            }
        }
        return out
    }

    public func session(_ session: ARSession, didFailWithError error: Error) {
        let ns = error as NSError
        let denied = ns.domain == ARError.errorDomain && ns.code == ARError.Code.cameraUnauthorized.rawValue
        notifyListeners("arError", data: ["code": denied ? "DENIED" : "ARKIT_\(ns.code)", "message": error.localizedDescription])
    }
}
