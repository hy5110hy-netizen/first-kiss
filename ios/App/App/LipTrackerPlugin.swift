import Foundation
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
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var session: ARSession?
    private var lastEmit: TimeInterval = 0

    @objc func isSupported(_ call: CAPPluginCall) {
        call.resolve(["supported": ARFaceTrackingConfiguration.isSupported])
    }

    @objc func start(_ call: CAPPluginCall) {
        guard ARFaceTrackingConfiguration.isSupported else {
            call.reject("이 기기는 얼굴 추적(TrueDepth)을 지원하지 않습니다.", "UNSUPPORTED")
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                guard granted else {
                    call.reject("카메라 권한이 없습니다.", "DENIED")
                    return
                }
                if self.session == nil {
                    let s = ARSession()
                    s.delegate = self
                    self.session = s
                }
                let cfg = ARFaceTrackingConfiguration()
                cfg.isLightEstimationEnabled = false
                cfg.maximumNumberOfTrackedFaces = 1
                self.session?.run(cfg, options: [.resetTracking, .removeExistingAnchors])
                call.resolve()
            }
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
        notifyListeners("lip", data: [
            "face": face.isTracked,
            "jaw": v(.jawOpen),
            "close": v(.mouthClose),
            "pucker": v(.mouthPucker),
            "funnel": v(.mouthFunnel)
        ])
    }

    public func session(_ session: ARSession, didFailWithError error: Error) {
        notifyListeners("lipError", data: ["message": error.localizedDescription])
    }
}
