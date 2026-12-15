import Foundation
import AVFoundation
import Capacitor

/// 하루 목소리: iOS에 들어 있는 한국어 여성 음성 중 가장 품질이 좋은 것(프리미엄 > 향상됨 > 기본)으로 대사를 읽는다.
@objc(HaruVoicePlugin)
public class HaruVoicePlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "HaruVoicePlugin"
    public let jsName = "HaruVoice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise)
    ]
    private let synth = AVSpeechSynthesizer()
    private var voice: AVSpeechSynthesisVoice?

    override public func load() {
        synth.delegate = self
        // 앱 오디오 세션을 건드리지 않아 배경음악·효과음(WebAudio)이 끊기지 않게
        synth.usesApplicationAudioSession = false
        voice = HaruVoicePlugin.pickVoice()
    }

    private static func pickVoice() -> AVSpeechSynthesisVoice? {
        let ko = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("ko") }
        func score(_ v: AVSpeechSynthesisVoice) -> Int {
            var s = v.quality == .enhanced ? 200 : 100
            if #available(iOS 16.0, *) { if v.quality == .premium { s = 300 } }
            if #available(iOS 17.0, *) { if v.gender == .female { s += 50 } }
            if v.name.lowercased().contains("yuna") || v.name.contains("유나") { s += 30 }
            return s
        }
        return ko.max(by: { score($0) < score($1) }) ?? AVSpeechSynthesisVoice(language: "ko-KR")
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let rate = Float(call.getDouble("rate") ?? 0.46)
        let pitch = Float(call.getDouble("pitch") ?? 1.12)
        let volume = Float(call.getDouble("volume") ?? 0.95)
        DispatchQueue.main.async {
            if self.synth.isSpeaking { self.synth.stopSpeaking(at: .immediate) }
            guard !text.isEmpty else { call.resolve(); return }
            let u = AVSpeechUtterance(string: text)
            u.voice = self.voice
            u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, rate))
            u.pitchMultiplier = max(0.5, min(2.0, pitch))
            u.volume = volume
            u.preUtteranceDelay = 0.05
            self.synth.speak(u)
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.synth.stopSpeaking(at: .immediate); call.resolve() }
    }

    @objc func info(_ call: CAPPluginCall) {
        let v = voice
        var q = "default"
        if let v = v {
            q = v.quality == .enhanced ? "enhanced" : "default"
            if #available(iOS 16.0, *) { if v.quality == .premium { q = "premium" } }
        }
        call.resolve(["name": v?.name ?? "", "quality": q])
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, willSpeakRangeOfSpeechString characterRange: NSRange, utterance: AVSpeechUtterance) {
        notifyListeners("word", data: [:])   // 입모양 동기화용
    }
    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        notifyListeners("end", data: [:])
    }
}
