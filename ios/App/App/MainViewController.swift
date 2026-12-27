import UIKit
import Capacitor

/// 앱 안에 직접 둔 플러그인(LipTracker, CharacterVoice, ARDate)을 브리지에 등록한다.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LipTrackerPlugin())
        bridge?.registerPluginInstance(CharacterVoicePlugin())
        bridge?.registerPluginInstance(ARDatePlugin())
    }
}
