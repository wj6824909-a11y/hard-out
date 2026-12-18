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
let ending = false;
let bossActive = false;
let stageTransition = 0;

let stage = 1;
let stageKills = 0;
let totalKills = 0;
let spawnTimer = 0;
let lastTime = 0;
let gameTime = 0;

const MAX_MONSTERS = 6;
const killsPerStage = 6;

const cooldowns = { sword: 0, spin: 0, fire: 0, heal: 0 };

const stages = [
    { name: "숲의 수호자", color: "#365314", bossColor: "#78350f", hp: 500, damage: 20 },
    { name: "동굴의 강철골렘", color: "#475569", bossColor: "#64748b", hp: 620, damage: 24 },
    { name: "얼음 심장왕", color: "#1e3a5f", bossColor: "#38bdf8", hp: 760, damage: 28 },
    { name: "사막의 모래군주", color: "#92400e", bossColor: "#d97706", hp: 920, damage: 32 },
    { name: "독 늪의 하이드라", color: "#3f6212", bossColor: "#84cc16", hp: 1100, damage: 36 },
    { name: "불꽃 마법사", color: "#7f1d1d", bossColor: "#ef4444", hp: 1300, damage: 40 },
    { name: "그림자 왕", color: "#312e81", bossColor: "#6d28d9", hp: 1550, damage: 45 },
    { name: "고대의 종말룡", color: "#111827", bossColor: "#b91c1c", hp: 1900, damage: 52 }
];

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
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
}

function createPlayer() {
    return {
        x: WIDTH / 2, y: HEIGHT / 2, size: 24,
        hp: 100, maxHp: 100, level: 1, xp: 0, nextXp: 50,
        attack: 15, speed: 180, potions: 3, direction: "down",
        invincible: 0, walking: false, walkPhase: 0, swordAnim: 0
    };
}

const monsterTypes = {
    slime: { hp: 30, damage: 5, speed: 48, xp: 10, color: "#4ade80", size: 22 },
    goblin: { hp: 50, damage: 8, speed: 67, xp: 20, color: "#fb923c", size: 26 },
    skeleton: { hp: 70, damage: 12, speed: 82, xp: 35, color: "#e5e7eb", size: 26 }
};

function createMonster(type) {
    const data = monsterTypes[type];
    const side = Math.floor(Math.random() * 4);
    let x;
    let y;

    if (side === 0) { x = 35; y = random(65, HEIGHT - 35); }
    else if (side === 1) { x = WIDTH - 35; y = random(65, HEIGHT - 35); }
    else if (side === 2) { x = random(35, WIDTH - 35); y = 65; }
    else { x = random(35, WIDTH - 35); y = HEIGHT - 35; }

    const scale = 1 + (stage - 1) * 0.16;
    const hp = Math.round(data.hp * scale);
    return {
        x, y, type, hp, maxHp: hp,
        damage: Math.round(data.damage * (1 + (stage - 1) * 0.14)),
        speed: data.speed * (1 + (stage - 1) * 0.10),
        xp: data.xp, color: data.color, size: data.size,
        attackTimer: 0, hitFlash: 0, hitAnim: 0,
        knockbackX: 0, knockbackY: 0, boss: false
    };
}

function createBoss() {
    const data = stages[stage - 1];
    const stageScale = 1 + (stage - 1) * 0.12;
    return {
        x: WIDTH / 2, y: 105,
        type: `boss${stage}`, name: data.name,
        hp: Math.round(data.hp * stageScale),
        maxHp: Math.round(data.hp * stageScale),
        damage: Math.round(data.damage * (1 + (stage - 1) * 0.08)),
        speed: 45 * (1 + (stage - 1) * 0.09),
        xp: 200 + stage * 50,
        color: data.bossColor, size: 72,
        attackTimer: 0, specialTimer: 2.2, hitFlash: 0, hitAnim: 0,
        knockbackX: 0, knockbackY: 0, boss: true
    };
}

function resetStageMonsters() {
    monsters = [];
    const types = stage >= 3 ? ["slime", "goblin", "skeleton"] : ["slime", "goblin"];
    for (let i = 0; i < 3; i++) {
        monsters.push(createMonster(types[Math.floor(Math.random() * types.length)]));
    }
}

function startGame() {
    player = createPlayer();
    monsters = [];
    projectiles = [];
    effects = [];
    roots = [];
    playing = true;
    ending = false;
    bossActive = false;
    stageTransition = 0;
    stage = 1;
    stageKills = 0;
    totalKills = 0;
    spawnTimer = 0;
    gameTime = 0;
    keys.clear();
    for (const skill in cooldowns) cooldowns[skill] = 0;
    resetStageMonsters();
    message("스테이지 1 시작! 몬스터 6마리를 처치하면 보스가 등장합니다.");
}

startBtn.addEventListener("click", startGame);

const gameKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "q", "e", "r", "f"]);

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

window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

function movePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("a") || keys.has("arrowleft")) dx--;
    if (keys.has("d") || keys.has("arrowright")) dx++;
    if (keys.has("w") || keys.has("arrowup")) dy--;
    if (keys.has("s") || keys.has("arrowdown")) dy++;

    player.walking = dx !== 0 || dy !== 0;
    if (!player.walking) return;

    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    player.x += dx * player.speed * dt;
    player.y += dy * player.speed * dt;
    player.x = clamp(player.x, 25, WIDTH - 25);
    player.y = clamp(player.y, 65, HEIGHT - 25);
    player.walkPhase += dt * 11;

    if (Math.abs(dx) > Math.abs(dy)) player.direction = dx > 0 ? "right" : "left";
    else player.direction = dy > 0 ? "down" : "up";
}

function getDirection() {
    switch (player.direction) {
        case "up": return { x: 0, y: -1 };
        case "down": return { x: 0, y: 1 };
        case "left": return { x: -1, y: 0 };
        default: return { x: 1, y: 0 };
    }
}

function addHitParticles(monster) {
    for (let i = 0; i < 7; i++) {
        effects.push({
            type: "hit", x: monster.x, y: monster.y,
            vx: random(-70, 70), vy: random(-90, 20),
            life: random(0.18, 0.32), color: i % 2 ? "#fff7ed" : "#fde047"
        });
    }
}

function damageMonster(monster, damage) {
    monster.hp -= damage;
    monster.hitFlash = 0.15;
    monster.hitAnim = 0.22;
    const dist = Math.max(1, distance(player, monster));
    monster.knockbackX = (monster.x - player.x) / dist * 150;
    monster.knockbackY = (monster.y - player.y) / dist * 150;
    addHitParticles(monster);

    if (monster.hp > 0) return;

    player.xp += monster.xp;
    levelUp();

    if (monster.boss) {
        bossActive = false;
        if (stage >= 8) {
            playing = false;
            ending = true;
            message("🏆 최종 보스 처치! 엔딩");
        } else {
            stageTransition = 3;
            message(`👑 ${monster.name} 처치! 잠시 후 다음 스테이지로 이동합니다.`);
        }
    } else {
        stageKills++;
        totalKills++;
        if (Math.random() < 0.2) player.potions++;
    }
    monsters = monsters.filter(m => m !== monster);
}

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

function swordAttack() {
    if (cooldowns.sword > 0) return;
    cooldowns.sword = 0.4;
    player.swordAnim = 0.18;
    const dir = getDirection();

    for (const monster of [...monsters]) {
        const dx = monster.x - player.x;
        const dy = monster.y - player.y;
        const forward = dx * dir.x + dy * dir.y;
        const sideways = Math.abs(dx * dir.y - dy * dir.x);
        if (forward > 0 && forward < 60 + monster.size / 2 && sideways < 28 + monster.size / 2) {
            damageMonster(monster, player.attack);
        }
    }
}

function spinAttack() {
    if (cooldowns.spin > 0) return;
    cooldowns.spin = 5;
    effects.push({ type: "spin", x: player.x, y: player.y, life: 0.35, maxLife: 0.35 });
    for (const monster of [...monsters]) {
        if (distance(player, monster) < 85 + monster.size / 2) damageMonster(monster, player.attack * 2);
    }
    message("🌀 회전 베기!");
}

function fireball() {
    if (cooldowns.fire > 0) return;
    cooldowns.fire = 3;
    const dir = getDirection();
    projectiles.push({
        x: player.x, y: player.y, vx: dir.x * 330, vy: dir.y * 330,
        radius: 8, damage: player.attack * 2.5, life: 2, enemy: false, fire: true
    });
    message("🔥 화염구 발사!");
}

function heal() {
    if (cooldowns.heal > 0 || player.hp >= player.maxHp) return;
    cooldowns.heal = 12;
    player.hp = Math.min(player.maxHp, player.hp + 30);
    for (let i = 0; i < 24; i++) {
        effects.push({
            type: "heal", x: player.x + random(-18, 18), y: player.y + random(12, 35),
            vx: random(-12, 12), vy: random(-55, -25), life: random(0.45, 0.85), color: i % 2 ? "#86efac" : "#f0fdf4"
        });
    }
    message("💚 회복 마법!");
}

function usePotion() {
    if (player.potions <= 0) { message("포션이 없습니다!"); return; }
    if (player.hp >= player.maxHp) return;
    player.potions--;
    player.hp = Math.min(player.maxHp, player.hp + 40);
    message("🧪 포션 사용!");
}

function damagePlayer(damage) {
    if (player.invincible > 0) return;
    player.hp = Math.max(0, player.hp - damage);
    player.invincible = 0.65;
    if (player.hp <= 0) {
        playing = false;
        message("💀 게임 오버! 다시 시작하세요.");
    }
}

function addProjectile(x, y, angle, speed, damage, enemy = true) {
    projectiles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: 8, damage, life: 3.2, enemy
    });
}

function bossSpecial(boss) {
    const angle = Math.atan2(player.y - boss.y, player.x - boss.x);
    const stageNumber = stage;

    if (stageNumber === 1) {
        for (let i = -2; i <= 2; i++) addProjectile(boss.x, boss.y, angle + i * 0.22, 155, 12);
    } else if (stageNumber === 2) {
        for (let i = 0; i < 3; i++) addProjectile(boss.x, boss.y, angle + (i - 1) * 0.12, 210, 15);
        for (let i = 0; i < 4; i++) addProjectile(boss.x, boss.y, i * Math.PI / 2, 120, 10);
    } else if (stageNumber === 3) {
        for (let i = 0; i < 12; i++) addProjectile(boss.x, boss.y, i * Math.PI * 2 / 12, 135, 14);
    } else if (stageNumber === 4) {
        boss.chargeTo = { x: player.x, y: player.y };
        boss.chargeTimer = 0.55;
        roots.push({ x: player.x, y: player.y, timer: 0.7, radius: 50 });
    } else if (stageNumber === 5) {
        for (let i = 0; i < 5; i++) roots.push({ x: player.x + random(-100, 100), y: player.y + random(-70, 70), timer: 0.8, radius: 38 });
        for (let i = 0; i < 8; i++) addProjectile(boss.x, boss.y, i * Math.PI / 4, 145, 16);
    } else if (stageNumber === 6) {
        for (let i = -3; i <= 3; i++) addProjectile(boss.x, boss.y, angle + i * 0.09, 260, 18);
    } else if (stageNumber === 7) {
        for (let i = 0; i < 16; i++) addProjectile(boss.x, boss.y, i * Math.PI * 2 / 16 + gameTime, 170, 17);
        roots.push({ x: player.x, y: player.y, timer: 1, radius: 55 });
    } else {
        for (let i = 0; i < 20; i++) addProjectile(boss.x, boss.y, i * Math.PI * 2 / 20, 155 + (i % 2) * 70, 20);
        roots.push({ x: player.x, y: player.y, timer: 0.75, radius: 65 });
    }
}

function updateMonsters(dt) {
    for (const monster of [...monsters]) {
        if (!playing) break;
        monster.attackTimer -= dt;
        monster.hitFlash = Math.max(0, monster.hitFlash - dt);
        monster.hitAnim = Math.max(0, monster.hitAnim - dt);
        monster.knockbackX *= Math.pow(0.05, dt);
        monster.knockbackY *= Math.pow(0.05, dt);
        monster.x += monster.knockbackX * dt;
        monster.y += monster.knockbackY * dt;

        const dx = player.x - monster.x;
        const dy = player.y - monster.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const enraged = monster.boss && monster.hp <= monster.maxHp * 0.5;
        const speed = monster.speed * (enraged ? 1.5 : 1);

        if (dist > monster.size / 2 + 20) {
            monster.x += dx / dist * speed * dt;
            monster.y += dy / dist * speed * dt;
        }

        if (dist < monster.size / 2 + 20 && monster.attackTimer <= 0) {
            damagePlayer(monster.damage);
            monster.attackTimer = monster.boss ? 1.1 : 1.4;
        }

        if (monster.boss) {
            if (monster.chargeTimer > 0) {
                monster.chargeTimer -= dt;
                const chargeAngle = Math.atan2(monster.chargeTo.y - monster.y, monster.chargeTo.x - monster.x);
                monster.x += Math.cos(chargeAngle) * 260 * dt;
                monster.y += Math.sin(chargeAngle) * 260 * dt;
            }
            monster.specialTimer -= dt;
            if (monster.specialTimer <= 0) {
                bossSpecial(monster);
                monster.specialTimer = enraged ? 2 : 3.5;
            }
        }
    }
}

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
                if (distance(p, monster) < p.radius + monster.size / 2) {
                    damageMonster(monster, p.damage);
                    p.life = 0;
                    break;
                }
            }
        }
    }
    projectiles = projectiles.filter(p => p.life > 0 && p.x > 0 && p.x < WIDTH && p.y > 0 && p.y < HEIGHT);
}

function updateRoots(dt) {
    for (const root of roots) {
        root.timer -= dt;
        if (root.timer <= 0 && !root.hit) {
            root.hit = true;
            if (distance(root, player) < root.radius) damagePlayer(20);
            for (let i = 0; i < 12; i++) {
                effects.push({ type: "hit", x: root.x, y: root.y, vx: random(-90, 90), vy: random(-90, 20), life: 0.35, color: "#bef264" });
            }
        }
    }
    roots = roots.filter(root => root.timer > -0.4);
}

function update(dt) {
    if (!playing) return;
    gameTime += dt;
    player.invincible = Math.max(0, player.invincible - dt);
    player.swordAnim = Math.max(0, player.swordAnim - dt);
    for (const skill in cooldowns) cooldowns[skill] = Math.max(0, cooldowns[skill] - dt);

    if (stageTransition > 0) {
        stageTransition -= dt;
        if (stageTransition <= 0) {
            stage++;
            stageKills = 0;
            projectiles = [];
            roots = [];
            resetStageMonsters();
            message(`스테이지 ${stage}: ${stages[stage - 1].name} 지역`);
        }
    }

    movePlayer(dt);
    updateMonsters(dt);
    updateProjectiles(dt);
    updateRoots(dt);

    for (const effect of effects) {
        effect.life -= dt;
        if (effect.vx !== undefined) {
            effect.x += effect.vx * dt;
            effect.y += effect.vy * dt;
            effect.vy += 80 * dt;
        }
    }
    effects = effects.filter(effect => effect.life > 0);

    if (!playing) return;

    if (stageKills >= killsPerStage && !bossActive && stageTransition <= 0) {
        monsters = [createBoss()];
        projectiles = [];
        roots = [];
        bossActive = true;
        message(`👑 ${stages[stage - 1].name}이 나타났습니다!`);
    }

    if (!bossActive) {
        spawnTimer += dt;
        if (spawnTimer >= 2.5 && monsters.length < MAX_MONSTERS) {
            spawnTimer = 0;
            const types = stage >= 3 ? ["slime", "goblin", "skeleton"] : ["slime", "goblin"];
            monsters.push(createMonster(types[Math.floor(Math.random() * types.length)]));
        }
    }
}

function drawBackground() {
    const data = stages[stage - 1];
    rectangle(0, 0, WIDTH, HEIGHT, data.color);
    for (let y = 0; y < HEIGHT; y += 40) {
        for (let x = 0; x < WIDTH; x += 40) {
            const variant = (x / 40 + y / 40) % 3;
            rectangle(x, y, 40, 40, variant === 0 ? "#286b3a" : data.color);
            rectangle(x + 8, y + 12, 3, 7, "#3b8247");
            rectangle(x + 13, y + 10, 3, 7, "#3b8247");
        }
    }
    for (let i = 0; i < 12; i++) {
        const x = 30 + i * 67;
        const y = i % 2 === 0 ? 45 : HEIGHT - 45;
        rectangle(x - 8, y, 16, 20, "#78350f");
        rectangle(x - 24, y - 22, 48, 34, "#14532d");
    }
}

function drawSword() {
    if (player.swordAnim <= 0) return;
    const dir = getDirection();
    const side = dir.x !== 0 ? dir.x : (dir.y > 0 ? 1 : -1);
    const cx = player.x + dir.x * 24;
    const cy = player.y + dir.y * 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(dir.y, dir.x));
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(-3, -3, 34, 6);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-7, -7, 7, 14);
    ctx.restore();
    if (side) {
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(Math.round(cx - 2), Math.round(cy - 2), 4, 4);
    }
}

function drawPlayer() {
    if (!player) return;
    const x = Math.round(player.x);
    const y = Math.round(player.y);
    ctx.save();
    if (player.invincible > 0 && Math.floor(gameTime * 15) % 2 === 0) ctx.globalAlpha = 0.45;
    const bob = player.walking ? Math.round(Math.sin(player.walkPhase) * 2) : 0;
    const step = player.walking ? Math.round(Math.sin(player.walkPhase) * 4) : 0;
    rectangle(x - 13, y + 12, 26, 6, "#163b27");
    rectangle(x - 10, y + 4 + step, 8, 14 - step, "#713f12");
    rectangle(x + 3, y + 4 - step, 8, 14 + step, "#713f12");
    rectangle(x - 14, y - 12 + bob, 28, 25, "#166534");
    rectangle(x - 9, y - 21 + bob, 18, 15, "#f2c18d");
    rectangle(x - 11, y - 24 + bob, 22, 7, "#78350f");
    rectangle(x + 3, y - 16 + bob, 3, 3, "#111827");
    rectangle(x - 12, y + 1 + bob, 24, 5, "#a16207");
    drawSword();
    ctx.restore();
}

function drawMonster(monster) {
    const x = Math.round(monster.x);
    const y = Math.round(monster.y);
    const s = monster.size;
    ctx.save();
    if (monster.hitFlash > 0) ctx.globalAlpha = 0.65;
    if (monster.hitAnim > 0) ctx.translate(random(-2, 2), random(-2, 2));

    if (monster.boss) {
        rectangle(x - 22, y - 25, 44, 55, monster.color);
        rectangle(x - 35, y - 42, 70, 35, monster.color);
        rectangle(x - 28, y - 52, 56, 25, "#365314");
        rectangle(x - 15, y - 5, 9, 9, "#facc15");
        rectangle(x + 7, y - 5, 9, 9, "#facc15");
        rectangle(x - 28, y + 20, 15, 20, monster.color);
        rectangle(x + 13, y + 20, 15, 20, monster.color);
    } else {
        rectangle(x - s / 2, y - s / 2, s, s, monster.color);
        rectangle(x - 7, y - 4, 4, 4, "#111827");
        rectangle(x + 4, y - 4, 4, 4, "#111827");
    }
    ctx.restore();

    const barWidth = monster.boss ? 100 : 32;
    rectangle(x - barWidth / 2, y - monster.size / 2 - 15, barWidth, 5, "#450a0a");
    rectangle(x - barWidth / 2, y - monster.size / 2 - 15, barWidth * Math.max(0, monster.hp) / monster.maxHp, 5, "#ef4444");
}

function drawEffects() {
    for (const effect of effects) {
        if (effect.type === "spin") {
            ctx.save();
            ctx.translate(effect.x, effect.y);
            ctx.rotate(gameTime * 18);
            ctx.fillStyle = "#67e8f9";
            for (let i = 0; i < 12; i++) {
                const angle = i * Math.PI * 2 / 12;
                ctx.fillRect(Math.round(Math.cos(angle) * 55), Math.round(Math.sin(angle) * 55), 8, 4);
            }
            ctx.restore();
        } else {
            ctx.fillStyle = effect.color;
            ctx.fillRect(Math.round(effect.x), Math.round(effect.y), effect.type === "heal" ? 3 : 5, effect.type === "heal" ? 7 : 5);
        }
    }

    for (const p of projectiles) {
        if (p.fire) {
            ctx.fillStyle = "#7f1d1d";
            ctx.fillRect(Math.round(p.x - 8), Math.round(p.y - 8), 16, 16);
            ctx.fillStyle = "#f97316";
            ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 5), 10, 10);
            ctx.fillStyle = "#fde047";
            ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
        } else {
            ctx.fillStyle = p.enemy ? "#a3e635" : "#fb923c";
            ctx.fillRect(Math.round(p.x - p.radius), Math.round(p.y - p.radius), p.radius * 2, p.radius * 2);
        }
    }

    for (const root of roots) {
        ctx.fillStyle = root.timer > 0 ? "#facc15" : "#a3e635";
        ctx.fillRect(Math.round(root.x - root.radius), Math.round(root.y - 3), root.radius * 2, 6);
        ctx.fillRect(Math.round(root.x - 3), Math.round(root.y - root.radius), 6, root.radius * 2);
    }
}

function drawHUD() {
    if (!player) return;
    rectangle(10, 10, 300, 48, "#10291d");
    rectangle(20, 20, 180, 13, "#450a0a");
    rectangle(20, 20, 180 * player.hp / player.maxHp, 13, "#ef4444");
    ctx.fillStyle = "white";
    ctx.font = "bold 13px Arial";
    ctx.fillText(`HP ${Math.ceil(player.hp)}/${player.maxHp}`, 22, 31);
    ctx.fillStyle = "#facc15";
    ctx.fillText(`LV ${player.level} XP ${player.xp}/${player.nextXp}`, 20, 49);
    ctx.fillText(`포션 ${player.potions}`, 215, 30);

    const skills = [
        ["SPACE 검", cooldowns.sword], ["Q 회전", cooldowns.spin],
        ["E 화염", cooldowns.fire], ["R 회복", cooldowns.heal]
    ];
    skills.forEach((skill, index) => {
        const x = 20 + index * 130;
        rectangle(x, HEIGHT - 40, 120, 28, "#10291d");
        ctx.fillStyle = skill[1] > 0 ? "#9ca3af" : "#facc15";
        ctx.font = "bold 12px Arial";
        const text = skill[1] > 0 ? `${skill[0]} ${skill[1].toFixed(1)}s` : `${skill[0]} READY`;
        ctx.fillText(text, x + 7, HEIGHT - 22);
    });

    ctx.fillStyle = "#facc15";
    ctx.font = "bold 14px Arial";
    ctx.fillText(`STAGE ${stage}/8  처치 ${stageKills}/${killsPerStage}`, WIDTH - 230, 60);

    if (bossActive) {
        const boss = monsters.find(m => m.boss);
        if (boss) {
            rectangle(300, 15, 480, 25, "#450a0a");
            rectangle(300, 15, 480 * Math.max(0, boss.hp) / boss.maxHp, 25, "#dc2626");
            ctx.fillStyle = "white";
            ctx.font = "bold 15px Arial";
            ctx.fillText(boss.name, 470, 33);
        }
    }
}

function drawEnding() {
    ctx.fillStyle = "rgba(0, 0, 0, 0.88)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#facc15";
    ctx.font = "bold 42px Arial";
    ctx.textAlign = "center";
    ctx.fillText("ENDING", WIDTH / 2, 190);
    ctx.fillStyle = "white";
    ctx.font = "bold 22px Arial";
    ctx.fillText("고대의 종말룡을 물리쳤다!", WIDTH / 2, 250);
    ctx.font = "16px Arial";
    ctx.fillText("이 세계의 평화가 다시 찾아왔습니다.", WIDTH / 2, 290);
    ctx.textAlign = "left";
}

function render() {
    drawBackground();
    if (!player) return;
    for (const monster of monsters) drawMonster(monster);
    drawPlayer();
    drawEffects();
    drawHUD();
    if (ending) drawEnding();
}

function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;
    update(dt);
    render();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
