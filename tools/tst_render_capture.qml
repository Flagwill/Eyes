// Copy next to a frozen ui/ build and create shots/ before running qmltestrunner.
// Each sample uses a fixed number of model steps, independent of compositor timing.
import QtQuick
import QtTest
import "ui" as Eyes
import "ui/eyes-core.js" as Core
Item {
    id: root
    width: 1000; height: 700
    Rectangle {
        id: pane
        anchors.fill: parent
        gradient: Gradient {
            GradientStop { position: 0; color: "#595576" }
            GradientStop { position: 1; color: "#e4caff" }
        }
        layer.enabled: true
    }
    Eyes.RiveEyeScene {
        id: eyes
        anchors.fill: parent
        wallpaper: pane
        simulation: Core.EyesCore.createSimulation({random: () => .5})
    }
    TestCase {
        name: "EyesCapture"
        when: windowShown
        function take(name, frames) {
            for (let i = 0; i < frames; ++i) eyes.advance(1/60);
            wait(55);
            const image = grabImage(root);
            const url = Qt.resolvedUrl("shots/" + name + ".png");
            image.save(decodeURIComponent(url.toString().replace(/^file:\/\//, "")));
        }
        function test_capture() {
            tryCompare(eyes,"loaded",true,10000);
            wait(300);
            for (const e of Core.EyesCore.EXPRESSIONS) {
                const sim = Core.EyesCore.createSimulation({random: () => .5});
                sim.setEmotion(e.id);
                eyes.simulation = sim;
                take(e.id+"-entry",15);
                take(e.id+"-held",63);
                sim.setPointer(.7,-.45,true);
                take(e.id+"-turned",15);
                sim.blink();
                take(e.id+"-blink",4);
            }
        }
    }
}
