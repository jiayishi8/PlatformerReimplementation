class Load extends Phaser.Scene {
    constructor() {
        super("loadScene");
    }

    preload() {
        this.load.setPath("./assets/");

        this.load.atlas(
            "platformer_characters",
            "tilemap-characters-packed.png",
            "tilemap-characters-packed.json"
        );

        this.load.tilemapTiledJSON(
            "platformerimplementation",
            "platformerimplementation.tmj"
        );

        this.load.image("industrial_tiles", "tilemap_packed_industrial.png");
        this.load.image("food_tiles", "tilemap_packed_food.png");
        this.load.image("tilemap_tiles", "tilemap_packed.png");
        this.load.image("interface_tiles", "tilemap_packed_interface.png");

        this.load.spritesheet("industrial_sheet", "tilemap_packed_industrial.png", {
            frameWidth: 18,
            frameHeight: 18
        });

        this.load.spritesheet("food_sheet", "tilemap_packed_food.png", {
            frameWidth: 18,
            frameHeight: 18
        });

        this.load.spritesheet("tilemap_sheet", "tilemap_packed.png", {
            frameWidth: 18,
            frameHeight: 18
        });

        this.load.spritesheet("interface_sheet", "tilemap_packed_interface.png", {
            frameWidth: 18,
            frameHeight: 18
        });
    }

    create() {
        this.createPlayerAnimations();
        this.scene.start("platformerScene");
    }

    createPlayerAnimations() {
        this.anims.create({
            key: "idle",
            defaultTextureKey: "platformer_characters",
            frames: [
                { frame: "tile_0000.png" }
            ],
            repeat: -1
        });

        this.anims.create({
            key: "walk",
            frames: this.anims.generateFrameNames("platformer_characters", {
                prefix: "tile_",
                start: 0,
                end: 1,
                suffix: ".png",
                zeroPad: 4
            }),
            frameRate: 15,
            repeat: -1
        });

        this.anims.create({
            key: "jump",
            defaultTextureKey: "platformer_characters",
            frames: [
                { frame: "tile_0001.png" }
            ]
        });
    }
}