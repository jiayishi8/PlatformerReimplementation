// Food Run Platformer
// Phaser 3 project intended to run through Live Server on index.html.

"use strict";

const config = {
    parent: "phaser-game",
    type: Phaser.CANVAS,
    width: window.innerWidth,
    height: window.innerHeight,
    scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    render: {
        pixelArt: true
    },
    physics: {
        default: "arcade",
        arcade: {
            debug: false,
            gravity: {
                x: 0,
                y: 0
            }
        }
    },
    scene: [Load, Platformer]
};

const game = new Phaser.Game(config);