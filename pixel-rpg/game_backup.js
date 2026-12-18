"use strict";

// ========================================
// PIXEL ADVENTURE RPG
// ========================================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const statusText = document.getElementById("status");
const startBtn = document.getElementById("startBtn");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

ctx.imageSmoothingEnabled = false;

const keys = new Set();

let player = null;
let monsters = [];
let projectiles = [];
let effects = [];
let roots = [];

let playing = false;
let bossActive = false;
let bossDefeated = false;

let kills = 0;
let spawnTimer = 0;
let lastTime = 0;
let gameTime = 0;

const MAX_MONSTERS = 6;

const cooldowns = {
    sword: 0,
    spin: 0,
    fire: 0,
    heal: 0
};

// ========================================
// 기본 함수
// ========================================

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function random(min, max) {
    return min + Math.random() * (max - min);
}

function message(text) {
    statusText.textContent = text;
}

function rectangle(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(
        Math.round(x),
        Math.round(y),
        Math.round(width),
        Math.round(height)
    );
}

// ========================================
// 플레이어 생성
// ========================================

function createPlayer() {
    return {
        x: WIDTH / 2,
        y: HEIGHT / 2,

        size: 24,

        hp: 100,
        maxHp: 100,

        level: 1,
        xp: 0,
        nextXp: 50,

        attack: 15,
        speed: 180,

        potions: 3,
        direction: "down",

        invincible: 0
    };
}

// ========================================
// 몬스터 설정
// ========================================

const monsterTypes = {
    slime: {
        hp: 30,
        damage: 5,
        speed: 48,
        xp: 10,
        color: "#4ade80",
        size: 22
    },

    goblin: {
        hp: 50,
        damage: 8,
        speed: 67,
        xp: 20,
        color: "#fb923c",
        size: 26
    },

    skeleton: {
        hp: 70,
        damage: 12,
        speed: 82,
        xp: 35,
        color: "#e5e7eb",
        size: 26
    }
};

// ========================================
// 몬스터 생성
// ========================================

function createMonster(type) {
    const data = monsterTypes[type];

    const side = Math.floor(Math.random() * 4);

    let x;
    let y;

    if (side === 0) {
        x = 35;
        y = random(65, HEIGHT - 35);
    } else if (side === 1) {
        x = WIDTH - 35;
        y = random(65, HEIGHT - 35);
    } else if (side === 2) {
        x = random(35, WIDTH - 35);
        y = 65;
    } else {
        x = random(35, WIDTH - 35);
        y = HEIGHT - 35;
    }

    return {
        x,
        y,
        type,

        hp: data.hp,
        maxHp: data.hp,

        damage: data.damage,
        speed: data.speed,
        xp: data.xp,

        color: data.color,
        size: data.size,

        attackTimer: 0,
        hitFlash: 0,

        boss: false
    };
}

// ========================================
// 보스 생성
// ========================================

function createBoss() {
    return {
        x: WIDTH / 2,
        y: 90,

        type: "guardian",

        hp: 500,
        maxHp: 500,

        damage: 20,
        speed: 45,
        xp: 200,

        color: "#854d0e",
        size: 72,

        attackTimer: 0,
        specialTimer: 2,
        hitFlash: 0,

        boss: true
    };
}

// ========================================
// 게임 시작
// ========================================

function startGame() {
    player = createPlayer();

    monsters = [];
    projectiles = [];
    effects = [];
    roots = [];

    playing = true;
    bossActive = false;
    bossDefeated = false;

    kills = 0;
    spawnTimer = 0;
    gameTime = 0;

    keys.clear();

    for (const skill in cooldowns) {
        cooldowns[skill] = 0;
    }

    monsters.push(createMonster("slime"));
    monsters.push(createMonster("slime"));
    monsters.push(createMonster("goblin"));

    message("모험 시작! 몬스터 6마리를 처치하면 보스가 등장합니다.");
}

startBtn.addEventListener("click", startGame);

// ========================================
// 키보드 입력
// ========================================

const gameKeys = new Set([
    "w", "a", "s", "d",
    "arrowup", "arrowdown",
    "arrowleft", "arrowright",
    " ", "q", "e", "r", "f"
]);

window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if (!gameKeys.has(key)) return;

    event.preventDefault();

    if (!playing) return;

    if (!keys.has(key)) {
        if (key === " ") swordAttack();
        if (key === "q") spinAttack();
        if (key === "e") fireball();
        if (key === "r") heal();
        if (key === "f") usePotion();
    }

    keys.add(key);
});

window.addEventListener("keyup", event => {
    keys.delete(event.key.toLowerCase());
});

window.addEventListener("blur", () => {
    keys.clear();
});

// ========================================
// 플레이어 이동
// ========================================

function movePlayer(dt) {
    let dx = 0;
    let dy = 0;

    if (keys.has("a") || keys.has("arrowleft")) dx--;
    if (keys.has("d") || keys.has("arrowright")) dx++;

    if (keys.has("w") || keys.has("arrowup")) dy--;
    if (keys.has("s") || keys.has("arrowdown")) dy++;

    if (dx === 0 && dy === 0) return;

    const length = Math.hypot(dx, dy);

    dx /= length;
    dy /= length;

    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;

    player.x = clamp(player.x, 25, WIDTH - 25);
    player.y = clamp(player.y, 65, HEIGHT - 25);

    if (Math.abs(dx) > Math.abs(dy)) {
        player.direction = dx > 0 ? "right" : "left";
    } else {
        player.direction = dy > 0 ? "down" : "up";
    }
}

// ========================================
// 공격 방향
// ========================================

function getDirection() {
    switch (player.direction) {
        case "up":
            return { x: 0, y: -1 };

        case "down":
            return { x: 0, y: 1 };

        case "left":
            return { x: -1, y: 0 };

        default:
            return { x: 1, y: 0 };
    }
}

// ========================================
// 몬스터 피해
// ========================================

function damageMonster(monster, damage) {
    monster.hp -= damage;
    monster.hitFlash = 0.15;

    effects.push({
        x: monster.x,
        y: monster.y,
        radius: 12,
        life: 0.25,
        color: "#fde047"
    });

    if (monster.hp > 0) return;

    player.xp += monster.xp;

    if (monster.boss) {
        bossDefeated = true;
        bossActive = false;
        playing = false;

        message("🏆 숲의 수호자를 처치했습니다! 게임 클리어!");
    } else {
        kills++;

        if (Math.random() < 0.2) {
            player.potions++;
        }
    }

    levelUp();

    monsters = monsters.filter(m => m !== monster);
}

// ========================================
// 경험치 및 레벨업
// ========================================

function levelUp() {
    while (player.xp >= player.nextXp) {
        player.xp -= player.nextXp;

        player.level++;
        player.nextXp = Math.floor(player.nextXp * 1.5);

        player.maxHp += 15;
        player.hp = player.maxHp;
        player.attack += 4;

        message(`⭐ 레벨 ${player.level} 달성!`);
    }
}

// ========================================
// 검 공격
// ========================================

function swordAttack() {
    if (cooldowns.sword > 0) return;

    cooldowns.sword = 0.4;

    const dir = getDirection();

    const hitX = player.x + dir.x * 35;
    const hitY = player.y + dir.y * 35;

    effects.push({
        x: hitX,
        y: hitY,
        radius: 32,
        life: 0.18,
        color: "#e5e7eb"
    });

    for (const monster of [...monsters]) {
        const dx = monster.x - player.x;
        const dy = monster.y - player.y;

        const forward = dx * dir.x + dy * dir.y;
        const sideways = Math.abs(dx * dir.y - dy * dir.x);

        if (
            forward > 0 &&
            forward < 60 + monster.size / 2 &&
            sideways < 28 + monster.size / 2
        ) {
            damageMonster(monster, player.attack);
        }
    }
}

// ========================================
// 회전 베기
// ========================================

function spinAttack() {
    if (cooldowns.spin > 0) return;

    cooldowns.spin = 5;

    effects.push({
        x: player.x,
        y: player.y,
        radius: 85,
        life: 0.35,
        color: "#67e8f9"
    });

    for (const monster of [...monsters]) {
        if (distance(player, monster) < 85 + monster.size / 2) {
            damageMonster(monster, player.attack * 2);
        }
    }

    message("🌀 회전 베기!");
}

// ========================================
// 화염구
// ========================================

function fireball() {
    if (cooldowns.fire > 0) return;

    cooldowns.fire = 3;

    const dir = getDirection();

    projectiles.push({
        x: player.x,
        y: player.y,

        vx: dir.x * 330,
        vy: dir.y * 330,

        radius: 10,
        damage: player.attack * 2.5,

        life: 2,
        enemy: false
    });

    message("🔥 화염구 발사!");
}

// ========================================
// 회복 마법
// ========================================

function heal() {
    if (cooldowns.heal > 0) return;

    if (player.hp >= player.maxHp) return;

    cooldowns.heal = 12;

    player.hp = Math.min(
        player.maxHp,
        player.hp + 30
    );

    effects.push({
        x: player.x,
        y: player.y,
        radius: 45,
        life: 0.5,
        color: "#4ade80"
    });

    message("💚 회복 마법!");
}

// ========================================
// 회복 포션
// ========================================

function usePotion() {
    if (player.potions <= 0) {
        message("포션이 없습니다!");
        return;
    }

    if (player.hp >= player.maxHp) return;

    player.potions--;

    player.hp = Math.min(
        player.maxHp,
        player.hp + 40
    );

    message("🧪 포션 사용!");
}

// ========================================
// 플레이어 피해
// ========================================

function damagePlayer(damage) {
    if (player.invincible > 0) return;

    player.hp = Math.max(0, player.hp - damage);
    player.invincible = 0.65;

    effects.push({
        x: player.x,
        y: player.y,
        radius: 30,
        life: 0.25,
        color: "#fb7185"
    });

    if (player.hp <= 0) {
        playing = false;
        message("💀 게임 오버! 다시 시작하세요.");
    }
}

// ========================================
// 보스 특수 공격
// ========================================

function bossSpecial(boss) {
    const angle = Math.atan2(
        player.y - boss.y,
        player.x - boss.x
    );

    for (let i = -2; i <= 2; i++) {
        const a = angle + i * 0.25;

        projectiles.push({
            x: boss.x,
            y: boss.y,

            vx: Math.cos(a) * 155,
            vy: Math.sin(a) * 155,

            radius: 8,
            damage: 12,

            life: 3,
            enemy: true
        });
    }

    roots.push({
        x: player.x,
        y: player.y,
        timer: 0.9,
        radius: 42
    });

    message("⚠️ 보스 공격을 피하세요!");
}

// ========================================
// 몬스터 AI
// ========================================

function updateMonsters(dt) {
    for (const monster of [...monsters]) {
        if (!playing) break;

        monster.attackTimer -= dt;
        monster.hitFlash = Math.max(0, monster.hitFlash - dt);

        const dx = player.x - monster.x;
        const dy = player.y - monster.y;

        const dist = Math.max(1, Math.hypot(dx, dy));

        const enraged =
            monster.boss &&
            monster.hp <= monster.maxHp * 0.5;

        const speed = monster.speed * (enraged ? 1.5 : 1);

        if (dist > monster.size / 2 + 20) {
            monster.x += dx / dist * speed * dt;
            monster.y += dy / dist * speed * dt;
        }

        if (
            dist < monster.size / 2 + 20 &&
            monster.attackTimer <= 0
        ) {
            damagePlayer(monster.damage);

            monster.attackTimer = monster.boss ? 1.1 : 1.4;
        }

        if (monster.boss) {
            monster.specialTimer -= dt;

            if (monster.specialTimer <= 0) {
                bossSpecial(monster);
                monster.specialTimer = enraged ? 2 : 3.5;
            }
        }
    }
}

// ========================================
// 투사체 업데이트
// ========================================

function updateProjectiles(dt) {
    for (const p of [...projectiles]) {
        if (!playing) break;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;

        if (p.enemy) {
            if (distance(p, player) < p.radius + player.size / 2) {
                damagePlayer(p.damage);
                p.life = 0;
            }
        } else {
            for (const monster of [...monsters]) {
                if (
                    distance(p, monster) <
                    p.radius + monster.size / 2
                ) {
                    damageMonster(monster, p.damage);
                    p.life = 0;
                    break;
                }
            }
        }
    }

    projectiles = projectiles.filter(p =>
        p.life > 0 &&
        p.x > 0 &&
        p.x < WIDTH &&
        p.y > 0 &&
        p.y < HEIGHT
    );
}

// ========================================
// 뿌리 공격 업데이트
// ========================================

function updateRoots(dt) {
    for (const root of roots) {
        root.timer -= dt;

        if (root.timer <= 0 && !root.hit) {
            root.hit = true;

            if (distance(root, player) < root.radius) {
                damagePlayer(20);
            }

            effects.push({
                x: root.x,
                y: root.y,
                radius: root.radius,
                life: 0.4,
                color: "#a3e635"
            });
        }
    }

    roots = roots.filter(root => root.timer > -0.4);
}

// ========================================
// 게임 업데이트
// ========================================

function update(dt) {
    if (!playing) return;

    gameTime += dt;

    player.invincible = Math.max(
        0,
        player.invincible - dt
    );

    for (const skill in cooldowns) {
        cooldowns[skill] = Math.max(
            0,
            cooldowns[skill] - dt
        );
    }

    movePlayer(dt);

    updateMonsters(dt);
    updateProjectiles(dt);
    updateRoots(dt);

    effects.forEach(effect => {
        effect.life -= dt;
    });

    effects = effects.filter(effect => effect.life > 0);

    if (!playing) return;

    if (kills >= 6 && !bossActive && !bossDefeated) {
        monsters = [createBoss()];

        projectiles = [];
        roots = [];

        bossActive = true;

        message("👑 숲의 수호자가 나타났습니다!");
    }

    if (!bossActive) {
        spawnTimer += dt;

        if (
            spawnTimer >= 2.5 &&
            monsters.length < MAX_MONSTERS
        ) {
            spawnTimer = 0;

            const types = ["slime", "goblin", "skeleton"];

            const type =
                types[Math.floor(Math.random() * types.length)];

            monsters.push(createMonster(type));
        }
    }
}

// ========================================
// 숲 배경
// ========================================

function drawBackground() {
    rectangle(0, 0, WIDTH, HEIGHT, "#245c35");

    for (let y = 0; y < HEIGHT; y += 40) {
        for (let x = 0; x < WIDTH; x += 40) {
            const variant = (x / 40 + y / 40) % 3;

            rectangle(
                x,
                y,
                40,
                40,
                variant === 0 ? "#286b3a" : "#245c35"
            );

            rectangle(x + 8, y + 12, 3, 7, "#3b8247");
            rectangle(x + 13, y + 10, 3, 7, "#3b8247");
        }
    }

    for (let i = 0; i < 12; i++) {
        const x = 30 + i * 67;
        const y = i % 2 === 0 ? 45 : HEIGHT - 45;

        rectangle(x - 8, y, 16, 20, "#78350f");
        rectangle(x - 24, y - 22, 48, 34, "#14532d");
        rectangle(x - 14, y - 32, 28, 18, "#166534");
    }
}

// ========================================
// 플레이어 그리기
// ========================================

function drawPlayer() {
    if (!player) return;

    const x = Math.round(player.x);
    const y = Math.round(player.y);

    ctx.save();

    if (
        player.invincible > 0 &&
        Math.floor(gameTime * 15) % 2 === 0
    ) {
        ctx.globalAlpha = 0.45;
    }

    rectangle(x - 13, y + 12, 26, 6, "#163b27");

    rectangle(x - 10, y + 4, 8, 14, "#713f12");
    rectangle(x + 3, y + 4, 8, 14, "#713f12");

    rectangle(x - 14, y - 12, 28, 25, "#166534");

    rectangle(x - 9, y - 21, 18, 15, "#f2c18d");

    rectangle(x - 11, y - 24, 22, 7, "#78350f");

    rectangle(x + 3, y - 16, 3, 3, "#111827");

    rectangle(x - 12, y + 1, 24, 5, "#a16207");

    rectangle(x + 15, y - 9, 5, 21, "#d1d5db");
    rectangle(x + 11, y + 6, 13, 4, "#facc15");

    ctx.restore();
}

// ========================================
// 몬스터 그리기
// ========================================

function drawMonster(monster) {
    const x = Math.round(monster.x);
    const y = Math.round(monster.y);
    const s = monster.size;

    ctx.save();

    if (monster.hitFlash > 0) {
        ctx.globalAlpha = 0.5;
    }

    if (monster.boss) {
        rectangle(x - 22, y - 25, 44, 55, "#78350f");

        rectangle(x - 35, y - 42, 70, 35, "#365314");

        rectangle(x - 28, y - 52, 56, 25, "#4d7c0f");

        rectangle(x - 15, y - 5, 9, 9, "#facc15");
        rectangle(x + 7, y - 5, 9, 9, "#facc15");

        rectangle(x - 28, y + 20, 15, 20, "#78350f");
        rectangle(x + 13, y + 20, 15, 20, "#78350f");
    } else {
        rectangle(
            x - s / 2,
            y - s / 2,
            s,
            s,
            monster.color
        );

        rectangle(x - 7, y - 4, 4, 4, "#111827");
        rectangle(x + 4, y - 4, 4, 4, "#111827");
    }

    ctx.restore();

    const barWidth = monster.boss ? 100 : 32;

    rectangle(
        x - barWidth / 2,
        y - monster.size / 2 - 15,
        barWidth,
        5,
        "#450a0a"
    );

    rectangle(
        x - barWidth / 2,
        y - monster.size / 2 - 15,
        barWidth * Math.max(0, monster.hp) / monster.maxHp,
        5,
        "#ef4444"
    );
}

// ========================================
// 공격 효과
// ========================================

function drawEffects() {
    for (const effect of effects) {
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 4;

        ctx.beginPath();
        ctx.arc(
            effect.x,
            effect.y,
            effect.radius,
            0,
            Math.PI * 2
        );
        ctx.stroke();
    }

    for (const p of projectiles) {
        ctx.fillStyle = p.enemy ? "#a3e635" : "#fb923c";

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    for (const root of roots) {
        ctx.strokeStyle = "#bef264";
        ctx.lineWidth = 3;

        ctx.beginPath();
        ctx.arc(root.x, root.y, root.radius, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// ========================================
// 게임 UI
// ========================================

function drawHUD() {
    if (!player) return;

    rectangle(10, 10, 280, 48, "#10291d");

    rectangle(20, 20, 180, 13, "#450a0a");

    rectangle(
        20,
        20,
        180 * player.hp / player.maxHp,
        13,
        "#ef4444"
    );

    ctx.fillStyle = "white";
    ctx.font = "bold 13px Arial";

    ctx.fillText(
        `HP ${Math.ceil(player.hp)}/${player.maxHp}`,
        22,
        31
    );

    ctx.fillStyle = "#facc15";

    ctx.fillText(
        `LV ${player.level} XP ${player.xp}/${player.nextXp}`,
        20,
        49
    );

    ctx.fillText(
        `포션 ${player.potions}`,
        215,
        30
    );

    // 스킬 재사용 대기시간
    const skills = [
        ["SPACE 검", cooldowns.sword],
        ["Q 회전", cooldowns.spin],
        ["E 화염", cooldowns.fire],
        ["R 회복", cooldowns.heal]
    ];

    skills.forEach((skill, index) => {
        const x = 20 + index * 130;

        rectangle(x, HEIGHT - 40, 120, 28, "#10291d");

        ctx.fillStyle = skill[1] > 0 ? "#9ca3af" : "#facc15";
        ctx.font = "bold 12px Arial";

        const text = skill[1] > 0
            ? `${skill[0]} ${skill[1].toFixed(1)}s`
            : `${skill[0]} READY`;

        ctx.fillText(text, x + 7, HEIGHT - 22);
    });

    if (bossActive) {
        const boss = monsters.find(m => m.boss);

        if (boss) {
            rectangle(300, 15, 480, 25, "#450a0a");

            rectangle(
                300,
                15,
                480 * Math.max(0, boss.hp) / boss.maxHp,
                25,
                "#dc2626"
            );

            ctx.fillStyle = "white";
            ctx.font = "bold 15px Arial";

            ctx.fillText("숲의 수호자", 460, 33);
        }
    }

    ctx.fillStyle = "#facc15";
    ctx.font = "bold 14px Arial";

    ctx.fillText(`처치 ${kills}/6`, WIDTH - 100, 60);
}

// ========================================
// 게임 화면 그리기
// ========================================

function render() {
    drawBackground();

    if (!player) return;

    for (const monster of monsters) {
        drawMonster(monster);
    }

    drawPlayer();
    drawEffects();
    drawHUD();
}

// ========================================
// 게임 루프
// ========================================

function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;

    const dt = Math.min(
        0.05,
        (timestamp - lastTime) / 1000
    );

    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
}

// ========================================
// 실행
// ========================================

requestAnimationFrame(gameLoop);