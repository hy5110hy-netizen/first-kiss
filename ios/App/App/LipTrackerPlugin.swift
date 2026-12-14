import Foundation
import UIKit
import Capacitor
import ARKit
import AVFoundation

/// 전면 TrueDepth 카메라(ARKit 얼굴 추적)로 입 모양 블렌드셰이프를 읽어 웹으로 보낸다.
/// 영상은 저장·전송하지 않고, 입 관련 수치만 기기 안에서 사용한다.
@objc(LipTrackerPlugin)
public class LipTrackerPlugin: CAPPlugin, CAPBridgedPlugin, ARSessionDelegate {
    public let identifier = "LipTrackerPlugin"
    public let jsName = "LipTracker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    private var session: ARSession?
    private var lastEmit: TimeInterval = 0

    @objc func isSupported(_ call: CAPPluginCall) {
        call.resolve(["supported": ARFaceTrackingConfiguration.isSupported])
    }

    private static func cameraStatus() -> String {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return "granted"
        case .notDetermined: return "prompt"
        case .restricted: return "restricted"
        case .denied: return "denied"
        @unknown default: return "denied"
        }
    }

    @objc func checkPermission(_ call: CAPPluginCall) {
        call.resolve(["camera": LipTrackerPlugin.cameraStatus(),
                      "raw": AVCaptureDevice.authorizationStatus(for: .video).rawValue])
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        if AVCaptureDevice.authorizationStatus(for: .video) != .notDetermined {
            call.resolve(["camera": LipTrackerPlugin.cameraStatus()])
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { _ in
            call.resolve(["camera": LipTrackerPlugin.cameraStatus()])
        }
    }

    /// iOS 설정 앱의 '첫 키스' 화면(카메라 권한 스위치가 있는 곳)을 연다.
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            call.resolve()
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard ARFaceTrackingConfiguration.isSupported else {
            call.reject("이 기기는 얼굴 추적(TrueDepth)을 지원하지 않습니다.", "UNSUPPORTED")
            return
        }
        let runSession = {
            if self.session == nil {
                let s = ARSession()
                s.delegate = self
                self.session = s
            }
            let cfg = ARFaceTrackingConfiguration()
            cfg.isLightEstimationEnabled = false
            cfg.maximumNumberOfTrackedFaces = 1
            self.session?.run(cfg, options: [.resetTracking, .removeExistingAnchors])
            call.resolve(["status": LipTrackerPlugin.cameraStatus()])
        }
        // 아직 묻지 않았을 때만 권한 창을 띄우고, 그 외에는 상태 값과 관계없이 일단 실행해 본다.
        // 실제로 막혀 있으면 ARKit이 didFailWithError(카메라 권한 없음)로 알려 준다.
        if AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined {
            AVCaptureDevice.requestAccess(for: .video) { granted in
                DispatchQueue.main.async {
                    if granted { runSession() } else { call.reject("카메라 권한이 없습니다.", "DENIED") }
                }
            }
        } else {
            DispatchQueue.main.async { runSession() }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.session?.pause()
            call.resolve()
        }
    }

    public func session(_ session: ARSession, didUpdate anchors: [ARAnchor]) {
        guard let face = anchors.compactMap({ $0 as? ARFaceAnchor }).first else { return }
        let now = CACurrentMediaTime()
        if now - lastEmit < 1.0 / 30.0 { return }
        lastEmit = now
        let b = face.blendShapes
        func v(_ k: ARFaceAnchor.BlendShapeLocation) -> Double { b[k]?.doubleValue ?? 0 }
        // 머리 기울기: 얼굴 x축(얼굴의 왼쪽 방향)이 중력 기준으로 얼마나 올라갔는지.
        // 사용자가 자기 오른쪽으로 고개를 기울이면 +
        let fx = face.transform.columns.0
        let tilt = asin(Double(max(-1, min(1, fx.y)))) * 180 / .pi
        // 카메라와 얼굴 사이 거리 (m) + 고개 좌우 돌림(yaw, 사용자 오른쪽 +)
        var dist = 0.0, yaw = 0.0
        if let cam = session.currentFrame?.camera.transform {
            let a = face.transform.columns.3, c = cam.columns.3
            let dx = Double(c.x - a.x), dy = Double(c.y - a.y), dz = Double(c.z - a.z)
            dist = (dx * dx + dy * dy + dz * dz).squareRoot()
            // 얼굴 정면(z축)과 '얼굴→카메라' 방향을 수평면에서 비교
            let fz = face.transform.columns.2
            let vx = dx, vz = dz, zx = Double(fz.x), zz = Double(fz.z)
            let crossY = vz * zx - vx * zz      // (v × fz).y : 사용자가 자기 왼쪽으로 돌리면 +
            let dot = vx * zx + vz * zz
            yaw = -atan2(crossY, dot) * 180 / .pi
        }
        notifyListeners("lip", data: [
            "face": face.isTracked,
            "jaw": v(.jawOpen),
            "close": v(.mouthClose),
            "pucker": v(.mouthPucker),
            "funnel": v(.mouthFunnel),
            "blinkL": v(.eyeBlinkLeft),
            "blinkR": v(.eyeBlinkRight),
            "smileL": v(.mouthSmileLeft),
            "smileR": v(.mouthSmileRight),
            "tilt": tilt,
            "yaw": yaw,
            "tongue": v(.tongueOut),
            "dist": dist
        ])
    }

    public func session(_ session: ARSession, didFailWithError error: Error) {
        let ns = error as NSError
        let unauthorized = ns.domain == ARError.errorDomain && ns.code == ARError.Code.cameraUnauthorized.rawValue
        notifyListeners("lipError", data: [
            "message": error.localizedDescription,
            "code": unauthorized ? "UNAUTHORIZED" : "ARKIT_\(ns.code)"
        ])
    }
}
