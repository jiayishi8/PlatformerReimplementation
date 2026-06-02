const PLAYER = {
    spawnX: 36,
    spawnY: 190,
    acceleration: 500,
    drag: 1600,
    maxVelocityX: 300,
    maxVelocityY: 900,
    jumpVelocity: -600
};

const WORLD = {
    gravityY: 1500,
    cameraZoom: 2.0,
    fallDeathPadding: 80
};

const TILESETS = [
    {
        tiledName: "tilemap_packed_industrial",
        imageKey: "industrial_tiles",
        sheetKey: "industrial_sheet"
    },
    {
        tiledName: "tilemap_packed_food",
        imageKey: "food_tiles",
        sheetKey: "food_sheet"
    },
    {
        tiledName: "tilemap_packed",
        imageKey: "tilemap_tiles",
        sheetKey: "tilemap_sheet"
    },
    {
        tiledName: "tilemap_packed_interface",
        imageKey: "interface_tiles",
        sheetKey: "interface_sheet"
    }
];

const LAYERS = {
    background: "Background",
    ground: "Ground",
    details: "Details",
    food: "food",
    water: "Water",
    end: "End"
};

class Platformer extends Phaser.Scene {
    constructor() {
        super("platformerScene");
    }

    init() {
        this.score = 0;
        this.totalCollectibles = 0;
        this.levelEnded = false;
        this.playerDead = false;
        this.wasOnGround = false;

        this.map = null;
        this.tilesets = [];
        this.layers = {};
        this.player = null;
        this.cursors = null;
        this.rKey = null;
        this.vfx = {};
        this.ui = {};
    }

    create() {
        this.physics.world.gravity.y = WORLD.gravityY;

        this.createMap();
        this.createGeneratedTextures();
        this.createPlayer();
        this.createCollectibles();
        this.createWaterHazards();
        this.createGoal();
        this.createParticles();
        this.createUI();
        this.createCollisions();
        this.createControls();
        this.configureCamera();
    }

    update() {
        if (Phaser.Input.Keyboard.JustDown(this.rKey)) {
            this.scene.restart();
            return;
        }

        if (this.levelEnded || this.playerDead) {
            return;
        }

        this.keepPlayerInsideHorizontalBounds();

        if (this.player.y > this.map.heightInPixels + WORLD.fallDeathPadding) {
            this.drownPlayer();
            return;
        }

        this.handlePlayerMovement();
    }

    createMap() {
        this.map = this.add.tilemap("platformerimplementation");

        this.tilesets = TILESETS
            .map((tilesetInfo) => {
                const tileset = this.map.addTilesetImage(
                    tilesetInfo.tiledName,
                    tilesetInfo.imageKey
                );

                if (!tileset) {
                    console.warn(`Missing tileset: ${tilesetInfo.tiledName}`);
                }

                return tileset;
            })
            .filter((tileset) => tileset !== null);

        this.layers.background = this.createTileLayer(LAYERS.background, 0);
        this.layers.ground = this.createTileLayer(LAYERS.ground, 5);
        this.layers.details = this.createTileLayer(LAYERS.details, 8);

        if (this.layers.ground) {
            this.layers.ground.setCollisionByExclusion([-1]);
            this.disableNonSolidTileCollision(this.layers.ground);
        }

        this.physics.world.setBounds(
            0,
            0,
            this.map.widthInPixels,
            this.map.heightInPixels + 600
        );
    }

    createTileLayer(layerName, depth) {
        if (!this.map.getLayer(layerName)) {
            console.warn(`Missing tile layer: ${layerName}`);
            return null;
        }

        const layer = this.map.createLayer(layerName, this.tilesets, 0, 0);
        layer.setDepth(depth);
        return layer;
    }

    createGeneratedTextures() {
        this.createCircleTexture("dustParticle", 8, 0xd6c8a8, 0.85);
        this.createCircleTexture("collectParticle", 8, 0xffdd55, 1);
        this.createCircleTexture("bubbleParticle", 6, 0x9de7ff, 0.55);
        this.createJumpParticleTexture();
    }

    createCircleTexture(key, size, color, alpha) {
        if (this.textures.exists(key)) {
            return;
        }

        const graphics = this.make.graphics({ x: 0, y: 0, add: false });
        graphics.fillStyle(color, alpha);
        graphics.fillCircle(size / 2, size / 2, size / 2);
        graphics.generateTexture(key, size, size);
        graphics.destroy();
    }

    createJumpParticleTexture() {
        if (this.textures.exists("jumpParticle")) {
            return;
        }

        const graphics = this.make.graphics({ x: 0, y: 0, add: false });
        graphics.fillStyle(0xffffff, 0.9);
        graphics.fillTriangle(0, 8, 4, 0, 8, 8);
        graphics.generateTexture("jumpParticle", 8, 8);
        graphics.destroy();
    }

    

    

    createPlayer() {
        this.player = this.physics.add.sprite(
            PLAYER.spawnX,
            PLAYER.spawnY,
            "platformer_characters",
            "tile_0000.png"
        );

        this.player.setDepth(12);
        this.player.setCollideWorldBounds(false);
        this.player.setDragX(PLAYER.drag);
        this.player.setMaxVelocity(PLAYER.maxVelocityX, PLAYER.maxVelocityY);
        this.player.anims.play("idle", true);
    }

    createCollectibles() {
        this.collectibles = this.physics.add.staticGroup();

        const foodLayer = this.map.getObjectLayer(LAYERS.food);

        if (!foodLayer) {
            console.warn("No food object layer found.");
            return;
        }

        for (const object of foodLayer.objects) {
            const texture = this.getTextureInfoFromGid(object.gid);
            const x = object.x + object.width / 2;
            const y = object.y - object.height / 2;

            const collectible = this.collectibles.create(x, y, texture.key, texture.frame);
            collectible.setDepth(10);
            collectible.refreshBody();

            this.totalCollectibles += 1;
        }
    }

    createWaterHazards() {
        this.waterZones = this.add.group();

        this.createWaterZonesFromObjectLayer();
        this.createWaterZonesFromTileProperties();
    }

    createWaterZonesFromObjectLayer() {
        const waterLayer = this.map.getObjectLayer(LAYERS.water);

        if (!waterLayer) {
            return;
        }

        for (const object of waterLayer.objects) {
            if (object.width === 0 || object.height === 0) {
                continue;
            }

            this.createDeathZone(
                object.x + object.width / 2,
                object.y + object.height / 2,
                object.width,
                object.height
            );
        }
    }

    createWaterZonesFromTileProperties() {
        const possibleWaterLayers = [
            this.layers.background,
            this.layers.ground,
            this.layers.details
        ].filter((layer) => layer !== null && layer !== undefined);

        for (const layer of possibleWaterLayers) {
            layer.forEachTile((tile) => {
                if (tile.index === -1 || !this.isWaterTile(tile)) {
                    return;
                }

                this.createDeathZone(
                    tile.pixelX + this.map.tileWidth / 2,
                    tile.pixelY + this.map.tileHeight / 2,
                    this.map.tileWidth,
                    this.map.tileHeight
                );
            });
        }
    }

    createDeathZone(x, y, width, height) {
        const zone = this.add.zone(x, y, width, height);
        this.physics.add.existing(zone, true);

        zone.body.setSize(width, height);
        zone.body.updateFromGameObject();

        this.waterZones.add(zone);
    }

    createGoal() {
        const endLayer = this.map.getObjectLayer(LAYERS.end);

        if (endLayer === null) {
            console.warn("didnt work (end goal)");
            return;
        }

        const goalObject = endLayer.objects.find((object) => object.name === "goal");

        if (goalObject === undefined) {
            console.warn("no object named goal found on the end layer");
            return;
        }

        this.goalZone = this.add.zone(
            goalObject.x + goalObject.width / 2,
            goalObject.y + goalObject.height / 2,
            goalObject.width,
            goalObject.height
        );

        this.physics.add.existing(this.goalZone, true);

        this.goalZone.body.setSize(goalObject.width, goalObject.height);
        this.goalZone.body.updateFromGameObject();
    }

    createParticles() {
        this.vfx.walkDust = this.add.particles(0, 0, "dustParticle", {
            emitting: false,
            frequency: 90,
            quantity: 1,
            lifespan: { min: 250, max: 450 },
            speedX: { min: -25, max: 25 },
            speedY: { min: -35, max: -10 },
            scale: { start: 0.65, end: 0 },
            alpha: { start: 0.55, end: 0 }
        });
        this.vfx.walkDust.setDepth(11);

        this.vfx.jumpDust = this.add.particles(0, 0, "jumpParticle", {
            emitting: false,
            lifespan: { min: 350, max: 600 },
            speed: { min: 70, max: 150 },
            angle: { min: 200, max: 340 },
            gravityY: 900,
            scale: { start: 0.9, end: 0 },
            alpha: { start: 0.8, end: 0 },
            rotate: { min: 0, max: 180 }
        });
        this.vfx.jumpDust.setDepth(11);

        this.vfx.landDust = this.add.particles(0, 0, "dustParticle", {
            emitting: false,
            lifespan: { min: 250, max: 450 },
            speedX: { min: -90, max: 90 },
            speedY: { min: -60, max: -20 },
            scale: { start: 0.75, end: 0 },
            alpha: { start: 0.45, end: 0 }
        });
        this.vfx.landDust.setDepth(11);

        this.vfx.collectBurst = this.add.particles(0, 0, "collectParticle", {
            emitting: false,
            lifespan: { min: 400, max: 800 },
            speed: { min: 80, max: 180 },
            angle: { min: 0, max: 360 },
            gravityY: 500,
            scale: { start: 0.9, end: 0 },
            alpha: { start: 1, end: 0 },
            rotate: { min: 0, max: 360 },
            blendMode: "ADD"
        });
        this.vfx.collectBurst.setDepth(20);

        this.createWaterBubbleEmitters();
    }

    createWaterBubbleEmitters() {
        if (!this.waterZones || this.waterZones.getLength() === 0) {
            return;
        }

        this.vfx.waterBubbles = [];

        for (const zone of this.waterZones.getChildren()) {
            const emitter = this.add.particles(zone.x, zone.y, "bubbleParticle", {
                x: { min: -zone.width / 2, max: zone.width / 2 },
                y: { min: -zone.height / 2, max: zone.height / 2 },
                frequency: 550,
                quantity: 1,
                lifespan: { min: 900, max: 1500 },
                speedY: { min: -35, max: -10 },
                speedX: { min: -8, max: 8 },
                scale: { start: 0.75, end: 0.1 },
                alpha: { start: 0.55, end: 0 }
            });

            emitter.setDepth(9);
            this.vfx.waterBubbles.push(emitter);
        }
    }

    createUI() {
        this.ui.collectibles = this.add.text(
            16,
            16,
            `Food: ${this.score}/${this.totalCollectibles}`,
            {
                fontFamily: "monospace",
                fontSize: "20px",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 4
            }
        );
        this.ui.collectibles.setScrollFactor(0);
        this.ui.collectibles.setDepth(1000);

        this.ui.instructions = this.add.text(
            16,
            44,
            "Arrows to move/jump  •  R to restart",
            {
                fontFamily: "monospace",
                fontSize: "14px",
                color: "#ffffff",
                stroke: "#000000",
                strokeThickness: 3
            }
        );
        this.ui.instructions.setScrollFactor(0);
        this.ui.instructions.setDepth(1000);

        this.ui.drowned = this.add.text(
            this.cameras.main.width / 2,
            this.cameras.main.height / 2,
            "You Drowned!",
            {
                fontFamily: "monospace",
                fontSize: "42px",
                color: "#ffffff",
                backgroundColor: "#000000cc",
                padding: {
                    x: 24,
                    y: 16
                }
            }
        );
        this.ui.drowned.setOrigin(0.5);
        this.ui.drowned.setScrollFactor(0);
        this.ui.drowned.setDepth(2000);
        this.ui.drowned.setVisible(false);
    }

    createCollisions() {
        if (this.layers.ground) {
            this.physics.add.collider(this.player, this.layers.ground);
        }

        this.physics.add.overlap(
            this.player,
            this.collectibles,
            this.collectItem,
            null,
            this
        );

        if (this.waterZones && this.waterZones.getLength() > 0) {
            this.physics.add.overlap(
                this.player,
                this.waterZones,
                this.drownPlayer,
                null,
                this
            );
        }

        if (this.goalZone) {
            this.physics.add.overlap(
                this.player,
                this.goalZone,
                this.finishLevel,
                null,
                this
            );
        }
    }

    createControls() {
        this.cursors = this.input.keyboard.createCursorKeys();
        this.rKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);

        this.input.keyboard.on("keydown-D", () => {
            this.physics.world.drawDebug = !this.physics.world.drawDebug;

            if (this.physics.world.debugGraphic) {
                this.physics.world.debugGraphic.clear();
            }
        });
    }

    configureCamera() {
        this.cameras.main.setBounds(
            0,
            0,
            this.map.widthInPixels,
            this.map.heightInPixels
        );

        this.cameras.main.startFollow(this.player, true, 0.25, 0.25);
        this.cameras.main.setDeadzone(80, 80);

        
        const zoomToFillHeight = this.cameras.main.height / this.map.heightInPixels;
        this.cameras.main.setZoom(Math.max(WORLD.cameraZoom, zoomToFillHeight));
    }

    handlePlayerMovement() {
        const onGround = this.player.body.blocked.down || this.player.body.touching.down;

        if (this.cursors.left.isDown) {
            this.movePlayerLeft(onGround);
        } else if (this.cursors.right.isDown) {
            this.movePlayerRight(onGround);
        } else {
            this.stopPlayerHorizontalMovement(onGround);
        }

        if (!onGround) {
            this.player.anims.play("jump", true);
            this.vfx.walkDust.stop();
        }

        if (onGround && !this.wasOnGround) {
            this.vfx.landDust.explode(10, this.player.x, this.player.y + 12);
        }

        if (onGround && Phaser.Input.Keyboard.JustDown(this.cursors.up)) {
            this.player.setVelocityY(PLAYER.jumpVelocity);
            this.vfx.jumpDust.explode(16, this.player.x, this.player.y + 12);
            this.playJumpSound();
        }

        this.wasOnGround = onGround;
    }

    movePlayerLeft(onGround) {
        this.player.setAccelerationX(-PLAYER.acceleration);
        this.player.resetFlip();

        if (onGround) {
            this.player.anims.play("walk", true);
            this.startWalkParticles(10);
        }
    }

    movePlayerRight(onGround) {
        this.player.setAccelerationX(PLAYER.acceleration);
        this.player.setFlip(true, false);

        if (onGround) {
            this.player.anims.play("walk", true);
            this.startWalkParticles(-10);
        }
    }

    stopPlayerHorizontalMovement(onGround) {
        this.player.setAccelerationX(0);
        this.vfx.walkDust.stop();

        if (onGround) {
            this.player.anims.play("idle", true);
        }
    }

    keepPlayerInsideHorizontalBounds() {
        if (this.player.x < 8) {
            this.player.x = 8;
            this.player.body.setVelocityX(0);
        }

        if (this.player.x > this.map.widthInPixels - 8) {
            this.player.x = this.map.widthInPixels - 8;
            this.player.body.setVelocityX(0);
        }
    }

    startWalkParticles(xOffset) {
        this.vfx.walkDust.startFollow(this.player, xOffset, 12, false);

        if (!this.vfx.walkDust.emitting) {
            this.vfx.walkDust.start();
        }
    }

    collectItem(player, item) {
        if (!item.active) {
            return;
        }

        const itemX = item.x;
        const itemY = item.y;

        item.disableBody(true, true);

        this.score += 1;
        this.ui.collectibles.setText(`Food: ${this.score}/${this.totalCollectibles}`);

        this.vfx.collectBurst.explode(20, itemX, itemY);
        this.playCollectSound();
    }

    drownPlayer() {
        if (this.playerDead || this.levelEnded) {
            return;
        }

        this.playerDead = true;

        this.player.setAcceleration(0, 0);
        this.player.setVelocity(0, 0);
        this.player.body.moves = false;
        this.player.setVisible(false);

        this.vfx.walkDust.stop();
        this.ui.drowned.setVisible(true);
        this.ui.drowned.setAlpha(1);

        this.cameras.main.shake(180, 0.006);
        this.playDrownSound();

        this.time.delayedCall(1000, () => {
            this.respawnPlayer();
        });
    }

    respawnPlayer() {
        this.player.setVisible(true);
        this.player.body.moves = true;
        this.player.setPosition(PLAYER.spawnX, PLAYER.spawnY);
        this.player.body.reset(PLAYER.spawnX, PLAYER.spawnY);
        this.player.setAcceleration(0, 0);
        this.player.setVelocity(0, 0);
        this.player.setDragX(PLAYER.drag);
        this.player.anims.play("idle", true);

        this.ui.drowned.setVisible(false);

        this.playerDead = false;
        this.wasOnGround = false;
    }

    finishLevel() {
        if (this.levelEnded || this.playerDead) {
            return;
        }

        this.levelEnded = true;

        this.player.setAcceleration(0, 0);
        this.player.setVelocity(0, 0);
        this.vfx.walkDust.stop();

        this.physics.pause();
        this.playWinSound();

        const message = [
            "LEVEL COMPLETE!",
            `Food collected: ${this.score}/${this.totalCollectibles}`,
            "Press R to restart"
        ].join("\n");

        this.ui.end = this.add.text(
            this.cameras.main.width / 2,
            this.cameras.main.height / 2,
            message,
            {
                fontFamily: "monospace",
                fontSize: "34px",
                align: "center",
                color: "#ffffff",
                backgroundColor: "#000000cc",
                padding: {
                    x: 24,
                    y: 18
                }
            }
        );

        this.ui.end.setOrigin(0.5);
        this.ui.end.setScrollFactor(0);
        this.ui.end.setDepth(2000);
    }

    disableNonSolidTileCollision(layer) {
        layer.forEachTile((tile) => {
            if (tile.index === -1) {
                return;
            }

            if (this.isNonSolidTile(tile)) {
                tile.setCollision(false, false, false, false);
            }
        });
    }

    isNonSolidTile(tile) {
        if (!tile || !tile.properties) {
            return false;
        }

        return (
            this.isTruthyTileProperty(tile, "water") ||
            this.isTruthyTileProperty(tile, "decorative") ||
            this.isTruthyTileProperty(tile, "shrub") ||
            this.isFalseyTileProperty(tile, "collides")
        );
    }

    isWaterTile(tile) {
        if (!tile || !tile.properties) {
            return false;
        }

        return this.isTruthyTileProperty(tile, "water");
    }

    isTruthyTileProperty(tile, propertyName) {
        return (
            tile.properties[propertyName] === true ||
            tile.properties[propertyName] === "true"
        );
    }

    isFalseyTileProperty(tile, propertyName) {
        return (
            tile.properties[propertyName] === false ||
            tile.properties[propertyName] === "false"
        );
    }

    getTextureInfoFromGid(gid) {
        if (gid === undefined) {
            return {
                key: "food_sheet",
                frame: 14
            };
        }

        // Tiled stores flip flags in the high bits. This removes them.
        const cleanGid = gid & 0x1fffffff;
        let matchingTileset = null;

        for (const tileset of this.map.tilesets) {
            if (cleanGid >= tileset.firstgid) {
                matchingTileset = tileset;
            }
        }

        if (!matchingTileset) {
            return {
                key: "food_sheet",
                frame: 14
            };
        }

        const matchingInfo = TILESETS.find(
            (tilesetInfo) => tilesetInfo.tiledName === matchingTileset.name
        );

        return {
            key: matchingInfo ? matchingInfo.sheetKey : "food_sheet",
            frame: cleanGid - matchingTileset.firstgid
        };
    }

    playTone(frequency, duration, waveType, volume) {
        try {
            if (!this.sound || !this.sound.context) {
                return;
            }

            const audioContext = this.sound.context;

            if (audioContext.state === "suspended") {
                audioContext.resume();
            }

            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            const currentTime = audioContext.currentTime;

            oscillator.type = waveType;
            oscillator.frequency.setValueAtTime(frequency, currentTime);

            gain.gain.setValueAtTime(volume, currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, currentTime + duration);

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start(currentTime);
            oscillator.stop(currentTime + duration);
        } catch (error) {
            console.warn("Unable to play generated tone:", error);
        }
    }

    playJumpSound() {
        this.playTone(330, 0.08, "square", 0.035);
    }

    playCollectSound() {
        this.playTone(660, 0.06, "triangle", 0.04);

        this.time.delayedCall(70, () => {
            this.playTone(880, 0.08, "triangle", 0.035);
        });
    }

    playDrownSound() {
        this.playTone(180, 0.16, "sine", 0.04);

        this.time.delayedCall(120, () => {
            this.playTone(100, 0.22, "sine", 0.035);
        });
    }

    playWinSound() {
        this.playTone(523, 0.09, "triangle", 0.035);

        this.time.delayedCall(110, () => {
            this.playTone(659, 0.09, "triangle", 0.035);
        });

        this.time.delayedCall(220, () => {
            this.playTone(784, 0.13, "triangle", 0.035);
        });
    }
}