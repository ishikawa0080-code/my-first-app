const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const coinCountElement = document.querySelector("#coin-count");
const messageElement = document.querySelector("#game-message");
const overlay = document.querySelector("#game-overlay");
const finalCoinCountElement = document.querySelector("#final-coin-count");

const VIEW_WIDTH = canvas.width;
const VIEW_HEIGHT = canvas.height;
const WORLD_WIDTH = 2700;
const GRAVITY = 1500;
const MOVE_SPEED = 280;
const JUMP_SPEED = 620;
const playerStart = { x: 70, y: 380 };

const platforms = [
    { x: 0, y: 450, width: 560, height: 100 },
    { x: 660, y: 450, width: 560, height: 100 },
    { x: 1320, y: 450, width: 560, height: 100 },
    { x: 1980, y: 450, width: 720, height: 100 },
    { x: 430, y: 350, width: 130, height: 18 },
    { x: 720, y: 350, width: 150, height: 18 },
    { x: 980, y: 300, width: 150, height: 18 },
    { x: 1430, y: 350, width: 150, height: 18 },
    { x: 1680, y: 310, width: 150, height: 18 },
    { x: 2070, y: 350, width: 150, height: 18 },
    { x: 2320, y: 300, width: 150, height: 18 }
];

const hazards = [
    { x: 300, y: 426, width: 42, height: 24 },
    { x: 790, y: 426, width: 42, height: 24 },
    { x: 1090, y: 426, width: 42, height: 24 },
    { x: 1510, y: 426, width: 42, height: 24 },
    { x: 1770, y: 426, width: 42, height: 24 },
    { x: 2150, y: 426, width: 42, height: 24 },
    { x: 2430, y: 426, width: 42, height: 24 }
];

const coins = [
    { x: 230, y: 390, collected: false },
    { x: 475, y: 305, collected: false },
    { x: 745, y: 305, collected: false },
    { x: 1040, y: 255, collected: false },
    { x: 1190, y: 390, collected: false },
    { x: 1470, y: 305, collected: false },
    { x: 1740, y: 265, collected: false },
    { x: 1850, y: 390, collected: false },
    { x: 2110, y: 305, collected: false },
    { x: 2380, y: 255, collected: false }
];

const input = { left: false, right: false, jump: false };
const player = {
    x: playerStart.x,
    y: playerStart.y,
    width: 34,
    height: 44,
    velocityY: 0,
    grounded: false
};

let cameraX = 0;
let coinCount = 0;
let previousTime = 0;
let gameWon = false;
let facing = 1;
let audioContext = null;

function ensureAudio() {
    if (!audioContext) {
        const AudioEngine = window.AudioContext || window.webkitAudioContext;
        if (AudioEngine) audioContext = new AudioEngine();
    }
    if (audioContext?.state === "suspended") audioContext.resume();
}

function playTone(frequency, duration, type = "sine", volume = 0.08, delay = 0) {
    if (!audioContext) return;
    const start = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
}

function playJumpSound() {
    playTone(220, 0.12, "square", 0.055);
    playTone(330, 0.11, "square", 0.04, 0.08);
}

function playCoinSound() {
    playTone(660, 0.08, "sine", 0.08);
    playTone(880, 0.12, "sine", 0.07, 0.07);
}

function playHazardSound() {
    playTone(180, 0.18, "sawtooth", 0.06);
    playTone(110, 0.22, "sawtooth", 0.05, 0.08);
}

function playClearSound() {
    [523, 659, 784, 1047].forEach((note, index) => {
        playTone(note, 0.22, "triangle", 0.08, index * 0.12);
    });
}

function resetGame() {
    player.x = playerStart.x;
    player.y = playerStart.y;
    player.velocityY = 0;
    player.grounded = false;
    facing = 1;
    cameraX = 0;
    coinCount = 0;
    gameWon = false;
    coins.forEach((coin) => { coin.collected = false; });
    coinCountElement.textContent = "0";
    messageElement.textContent = "旗をめざそう！";
    overlay.hidden = true;
    input.jump = false;
}

function overlaps(a, b) {
    return a.x < b.x + b.width
        && a.x + a.width > b.x
        && a.y < b.y + b.height
        && a.y + a.height > b.y;
}

function update(deltaTime) {
    if (gameWon) return;

    const horizontalDirection = Number(input.right) - Number(input.left);
    if (horizontalDirection !== 0) facing = horizontalDirection;
    player.x += horizontalDirection * MOVE_SPEED * deltaTime;
    player.x = Math.max(0, Math.min(WORLD_WIDTH - player.width, player.x));

    if (input.jump && player.grounded) {
        player.velocityY = -JUMP_SPEED;
        player.grounded = false;
        playJumpSound();
    }

    const previousBottom = player.y + player.height;
    player.velocityY += GRAVITY * deltaTime;
    player.y += player.velocityY * deltaTime;
    player.grounded = false;

    if (player.velocityY >= 0) {
        for (const platform of platforms) {
            const horizontalOverlap = player.x + player.width > platform.x
                && player.x < platform.x + platform.width;
            const crossedTop = previousBottom <= platform.y
                && player.y + player.height >= platform.y;

            if (horizontalOverlap && crossedTop) {
                player.y = platform.y - player.height;
                player.velocityY = 0;
                player.grounded = true;
            }
        }
    }

    if (player.y > VIEW_HEIGHT + 100) {
        respawn();
    }

    const playerBox = { x: player.x + 4, y: player.y + 4, width: player.width - 8, height: player.height - 4 };
    if (hazards.some((hazard) => overlaps(playerBox, hazard))) {
        playHazardSound();
        respawn();
    }

    for (const coin of coins) {
        if (!coin.collected && overlaps(playerBox, { x: coin.x - 12, y: coin.y - 12, width: 24, height: 24 })) {
            coin.collected = true;
            coinCount += 1;
            coinCountElement.textContent = String(coinCount);
            playCoinSound();
        }
    }

    if (player.x >= 2580) {
        gameWon = true;
        finalCoinCountElement.textContent = String(coinCount);
        messageElement.textContent = "ステージクリア！";
        overlay.hidden = false;
        playClearSound();
    }

    cameraX = Math.max(0, Math.min(WORLD_WIDTH - VIEW_WIDTH, player.x - VIEW_WIDTH * 0.35));
}

function respawn() {
    player.x = Math.max(playerStart.x, player.x - 130);
    player.y = playerStart.y;
    player.velocityY = 0;
    player.grounded = false;
    messageElement.textContent = "トゲに注意！";
}

function drawBackground() {
    const sky = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
    sky.addColorStop(0, "#09031f");
    sky.addColorStop(0.58, "#171044");
    sky.addColorStop(1, "#33206a");
    context.fillStyle = sky;
    context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    const sunX = 790 - cameraX * 0.05;
    const sunY = 96;
    context.save();
    context.translate(sunX, sunY);
    context.shadowColor = "#ff63d8";
    context.shadowBlur = 30;
    context.strokeStyle = "rgba(255, 99, 216, 0.9)";
    context.lineWidth = 6;
    context.beginPath();
    context.arc(0, 0, 52, 0, Math.PI * 2);
    context.stroke();
    const sunGlow = context.createRadialGradient(0, 0, 8, 0, 0, 46);
    sunGlow.addColorStop(0, "#fff7ff");
    sunGlow.addColorStop(0.38, "#ff90e2");
    sunGlow.addColorStop(1, "#5e42af");
    context.fillStyle = sunGlow;
    context.beginPath();
    context.arc(0, 0, 40, 0, Math.PI * 2);
    context.fill();
    context.restore();

    for (let i = 0; i < 10; i += 1) {
        const buildingWidth = 74 + (i % 3) * 18;
        const buildingHeight = 120 + (i * 37) % 150;
        const buildingX = i * 115 - (cameraX * 0.16 % 115);
        context.fillStyle = i % 2 ? "#100a32" : "#130c3c";
        context.fillRect(buildingX, 450 - buildingHeight, buildingWidth, buildingHeight);
        context.strokeStyle = i % 3 ? "rgba(99, 234, 255, 0.28)" : "rgba(255, 99, 216, 0.35)";
        context.lineWidth = 1;
        context.strokeRect(buildingX, 450 - buildingHeight, buildingWidth, buildingHeight);
        context.fillStyle = i % 2 ? "#ff63d8" : "#63eaff";
        for (let windowY = 450 - buildingHeight + 20; windowY < 430; windowY += 24) {
            for (let windowX = buildingX + 12; windowX < buildingX + buildingWidth - 8; windowX += 20) {
                if ((windowX + windowY + i) % 3 !== 0) context.fillRect(windowX, windowY, 7, 3);
            }
        }
    }

    context.strokeStyle = "rgba(126, 209, 255, 0.22)";
    context.lineWidth = 1;
    const rainOffset = (performance.now() * 0.18) % 28;
    for (let i = 0; i < 42; i += 1) {
        const rainX = (i * 29 - cameraX * 0.08 - rainOffset) % (VIEW_WIDTH + 40);
        const rainY = (i * 53 + rainOffset * 2) % VIEW_HEIGHT;
        context.beginPath();
        context.moveTo(rainX, rainY);
        context.lineTo(rainX - 7, rainY + 16);
        context.stroke();
    }
}

function drawWorld() {
    context.save();
    context.translate(-cameraX, 0);

    for (const platform of platforms) {
        context.shadowColor = "#63eaff";
        context.shadowBlur = 12;
        context.fillStyle = "#63eaff";
        context.fillRect(platform.x, platform.y, platform.width, 12);
        context.shadowBlur = 0;
        context.fillStyle = "#17113d";
        context.fillRect(platform.x, platform.y + 12, platform.width, platform.height - 12);
        context.fillStyle = "rgba(255, 99, 216, 0.22)";
        for (let x = platform.x + 14; x < platform.x + platform.width; x += 38) {
            context.fillRect(x, platform.y + 26, 4, 4);
        }
    }

    for (const hazard of hazards) {
        context.shadowColor = "#ff3c72";
        context.shadowBlur = 12;
        context.fillStyle = "#ff3c72";
        for (let x = hazard.x; x < hazard.x + hazard.width; x += 14) {
            context.beginPath();
            context.moveTo(x, hazard.y + hazard.height);
            context.lineTo(x + 7, hazard.y);
            context.lineTo(x + 14, hazard.y + hazard.height);
            context.closePath();
            context.fill();
        }
        context.shadowBlur = 0;
    }

    for (const coin of coins) {
        if (coin.collected) continue;
        context.save();
        context.translate(coin.x, coin.y);
        context.rotate(performance.now() * 0.004);
        context.shadowColor = "#ffe45d";
        context.shadowBlur = 16;
        context.fillStyle = "#ffe45d";
        context.beginPath();
        context.arc(0, 0, 11, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "#ff63d8";
        context.lineWidth = 3;
        context.stroke();
        context.fillStyle = "#fff9bd";
        context.fillRect(-2, -6, 3, 8);
        context.restore();
    }

    drawGoal();
    drawPlayer();
    context.restore();
}

function drawGoal() {
    context.shadowColor = "#63eaff";
    context.shadowBlur = 14;
    context.fillStyle = "#31406f";
    context.fillRect(2590, 315, 8, 135);
    context.fillStyle = "#ff63d8";
    context.beginPath();
    context.moveTo(2598, 318);
    context.lineTo(2650, 336);
    context.lineTo(2598, 354);
    context.closePath();
    context.fill();
    context.fillStyle = "#fff";
    context.font = "bold 15px sans-serif";
    context.fillText("GOAL", 2603, 341);
    context.shadowBlur = 0;
}

function drawPlayer() {
    const isMoving = input.left || input.right;
    const isJumping = !player.grounded;
    const runPhase = Math.floor(performance.now() / 100) % 2;
    const centerX = player.x + player.width / 2;
    const centerY = player.y + player.height / 2;

    context.save();
    context.translate(centerX, centerY);
    context.scale(facing, 1);

    // Flowing cape
    context.fillStyle = "#ef4d67";
    context.beginPath();
    context.moveTo(-10, -5);
    context.quadraticCurveTo(-31 - (isMoving ? runPhase * 3 : 0), 2, -24, 20);
    context.lineTo(-8, 13);
    context.closePath();
    context.fill();

    // Dark heroic outfit
    context.fillStyle = "#263b56";
    context.beginPath();
    context.roundRect(-13, -8, 26, 31, 8);
    context.fill();
    context.fillStyle = "#55b8e6";
    context.beginPath();
    context.moveTo(-10, 0);
    context.lineTo(10, 0);
    context.lineTo(7, 20);
    context.lineTo(-7, 20);
    context.closePath();
    context.fill();
    context.fillStyle = "#ffd45c";
    context.beginPath();
    context.moveTo(0, 3);
    context.lineTo(5, 8);
    context.lineTo(0, 13);
    context.lineTo(-5, 8);
    context.closePath();
    context.fill();

    // Head, mask, and hair
    context.fillStyle = "#f0b27a";
    context.beginPath();
    context.arc(0, -17, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#18304d";
    context.beginPath();
    context.moveTo(-13, -23);
    context.quadraticCurveTo(-8, -34, 4, -30);
    context.quadraticCurveTo(15, -29, 13, -18);
    context.lineTo(8, -23);
    context.quadraticCurveTo(1, -20, -12, -16);
    context.closePath();
    context.fill();
    context.fillStyle = "#63d4ff";
    context.beginPath();
    context.roundRect(-10, -20, 20, 7, 3);
    context.fill();
    context.fillStyle = "#10243a";
    context.fillRect(4, -18, 3, 2);

    // Arms: raised and heroic in the jump pose
    context.strokeStyle = "#f0b27a";
    context.lineWidth = 6;
    context.lineCap = "round";
    context.beginPath();
    if (isJumping) {
        context.moveTo(-9, -2);
        context.lineTo(-18, -16);
        context.moveTo(9, -2);
        context.lineTo(19, -13);
    } else {
        context.moveTo(-10, 3);
        context.lineTo(-17, 14 + (isMoving && runPhase ? 4 : 0));
        context.moveTo(10, 3);
        context.lineTo(17, 14 + (isMoving && !runPhase ? 4 : 0));
    }
    context.stroke();

    // Gloves
    context.fillStyle = "#347fa4";
    context.beginPath();
    if (isJumping) {
        context.arc(-18, -16, 5, 0, Math.PI * 2);
        context.arc(19, -13, 5, 0, Math.PI * 2);
    } else {
        context.arc(-17, 14 + (isMoving && runPhase ? 4 : 0), 5, 0, Math.PI * 2);
        context.arc(17, 14 + (isMoving && !runPhase ? 4 : 0), 5, 0, Math.PI * 2);
    }
    context.fill();

    // Boots: bent knees and legs for a clear airborne pose
    context.fillStyle = "#18304d";
    context.strokeStyle = "#18304d";
    context.lineWidth = 7;
    context.beginPath();
    if (isJumping) {
        context.moveTo(-7, 19);
        context.lineTo(-16, 27);
        context.moveTo(7, 19);
        context.lineTo(16, 24);
    } else {
        const legSwing = isMoving ? (runPhase ? 5 : -5) : 0;
        context.moveTo(-7, 19);
        context.lineTo(-8 - legSwing, 30);
        context.moveTo(7, 19);
        context.lineTo(8 + legSwing, 30);
    }
    context.stroke();
    context.fillStyle = "#ffd45c";
    if (isJumping) {
        context.fillRect(-23, 24, 14, 7);
        context.fillRect(11, 21, 14, 7);
    } else {
        context.fillRect(-16, 27, 14, 7);
        context.fillRect(4, 27, 14, 7);
    }
    context.restore();
}

function frame(time) {
    const deltaTime = Math.min((time - previousTime) / 1000 || 0, 1 / 30);
    previousTime = time;
    update(deltaTime);
    drawBackground();
    drawWorld();
    requestAnimationFrame(frame);
}

function setKeyState(event, isPressed) {
    ensureAudio();
    const key = event.key.toLowerCase();
    const handledKeys = ["arrowleft", "arrowright", "arrowup", " ", "a", "d", "w"];
    if (handledKeys.includes(key)) event.preventDefault();

    if (key === "arrowleft" || key === "a") input.left = isPressed;
    if (key === "arrowright" || key === "d") input.right = isPressed;
    if (key === "arrowup" || key === " " || key === "w") input.jump = isPressed;
}

window.addEventListener("keydown", (event) => setKeyState(event, true));
window.addEventListener("keyup", (event) => setKeyState(event, false));
window.addEventListener("blur", () => {
    input.left = false;
    input.right = false;
    input.jump = false;
});

document.querySelectorAll("[data-control]").forEach((button) => {
    const control = button.dataset.control;
    const press = (event) => {
        event.preventDefault();
        ensureAudio();
        input[control] = true;
        if (button.setPointerCapture && event.pointerId !== undefined) {
            button.setPointerCapture(event.pointerId);
        }
    };
    const release = () => { input[control] = false; };

    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
});

document.querySelector("#restart-button").addEventListener("click", () => {
    ensureAudio();
    resetGame();
});
resetGame();
requestAnimationFrame(frame);
