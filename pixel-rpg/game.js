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
    { name: "나무 정령", color: "#365314", bossColor: "#78350f", hp: 500, damage: 20 },
    { name: "그림자 늑대", color: "#26342f", bossColor: "#334155", hp: 620, damage: 24 },
    { name: "유적 골렘", color: "#6f6658", bossColor: "#78716c", hp: 760, damage: 28 },
    { name: "독의 여왕", color: "#526b30", bossColor: "#65a30d", hp: 920, damage: 32 },
    { name: "화염 마왕", color: "#74352d", bossColor: "#991b1b", hp: 1100, damage: 36 },
    { name: "서리 거인", color: "#88aebe", bossColor: "#93c5fd", hp: 1300, damage: 40 },
    { name: "그림자 군주", color: "#38345f", bossColor: "#111827", hp: 1550, damage: 45 },
    { name: "고대 마왕", color: "#49343d", bossColor: "#7f1d1d", hp: 1900, damage: 52 }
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
        invincible: 0, walking: false, walkPhase: 0, swordAnim: 0,
        spinAnim: 0, defending: false, hitAnim: 0, shieldFlash: 0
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
        knockbackX: 0, knockbackY: 0, boss: false,
        walkPhase: random(0, 6), attackAnim: 0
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
        knockbackX: 0, knockbackY: 0, boss: true,
        warningActive: false, warningTimer: 0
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

const gameKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "q", "e", "r", "f", "shift"]);

window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    if (!gameKeys.has(key)) return;
    event.preventDefault();
    if (!playing) return;
    if (key === "shift") {
        player.defending = true;
        keys.add(key);
        return;
    }
    if (player.defending) return;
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
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (key === "shift" && player) player.defending = false;
});

window.addEventListener("blur", () => {
    keys.clear();
    if (player) player.defending = false;
});

function movePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("a") || keys.has("arrowleft")) dx--;
    if (keys.has("d") || keys.has("arrowright")) dx++;
    if (keys.has("w") || keys.has("arrowup")) dy--;
    if (keys.has("s") || keys.has("arrowdown")) dy++;

    player.defending = keys.has("shift");
    player.walking = dx !== 0 || dy !== 0;
    if (!player.walking) return;

    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    const moveSpeed = player.speed * (player.defending ? 0.5 : 1);
    player.x += dx * moveSpeed * dt;
    player.y += dy * moveSpeed * dt;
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
    player.spinAnim = 0.35;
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
    const defended = player.defending;
    const appliedDamage = defended ? damage * 0.3 : damage;
    player.hp = Math.max(0, player.hp - appliedDamage);
    player.hitAnim = 0.25;
    if (defended) {
        player.shieldFlash = 0.3;
        for (let i = 0; i < 10; i++) {
            effects.push({
                type: "shield", x: player.x + random(-24, 24), y: player.y + random(-24, 24),
                vx: random(-20, 20), vy: random(-20, 20), life: 0.25, color: "#60a5fa"
            });
        }
    }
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
            if (monster.warningActive) {
                monster.warningTimer -= dt;
                if (monster.warningTimer <= 0) {
                    bossSpecial(monster);
                    monster.warningActive = false;
                    monster.specialTimer = enraged ? 2 : 3.5;
                }
            } else {
                monster.specialTimer -= dt;
                if (monster.specialTimer <= 0.85) {
                    monster.warningActive = true;
                    monster.warningTimer = 0.65;
                }
            }
            if (monster.chargeTimer > 0) {
                monster.chargeTimer -= dt;
                const chargeAngle = Math.atan2(monster.chargeTo.y - monster.y, monster.chargeTo.x - monster.x);
                monster.x += Math.cos(chargeAngle) * 260 * dt;
                monster.y += Math.sin(chargeAngle) * 260 * dt;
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
    player.spinAnim = Math.max(0, player.spinAnim - dt);
    player.hitAnim = Math.max(0, player.hitAnim - dt);
    player.shieldFlash = Math.max(0, player.shieldFlash - dt);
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
    const palettes = [
        ["#315b35", "#274a2d", "#496f40", "숲"],
        ["#26342f", "#1b2623", "#405249", "어두운 숲"],
        ["#6f6658", "#554d43", "#918778", "고대 유적"],
        ["#526b30", "#405424", "#78944a", "독의 늪"],
        ["#74352d", "#542724", "#9b4d3e", "화염 동굴"],
        ["#88aebe", "#668d9f", "#c8dde4", "얼음 성"],
        ["#38345f", "#292749", "#59527d", "어둠의 요새"],
        ["#49343d", "#352631", "#76505a", "최후의 성"]
    ];
    const palette = palettes[stage - 1];
    rectangle(0, 0, WIDTH, HEIGHT, palette[0]);
    for (let y = 55; y < HEIGHT; y += 32) {
        for (let x = 0; x < WIDTH; x += 32) {
            const shade = ((x / 32 + y / 32) % 2 === 0) ? palette[1] : palette[0];
            rectangle(x, y, 32, 32, shade);
            rectangle(x + 24, y, 8, 32, palette[2]);
            rectangle(x, y + 24, 32, 8, "rgba(0,0,0,0.10)");
        }
    }
    drawStageScenery(stage);
}

function drawStageScenery(stageNumber) {
    const positions = [[55, 120], [175, 85], [330, 105], [690, 120], [760, 230], [120, 390], [650, 390]];
    for (let i = 0; i < positions.length; i++) {
        const [x, y] = positions[i];
        if (stageNumber === 1 || stageNumber === 2) drawPixelTree(x, y, stageNumber === 2);
        else if (stageNumber === 3) drawRuins(x, y);
        else if (stageNumber === 4) drawSwamp(x, y);
        else if (stageNumber === 5) drawLavaRock(x, y);
        else if (stageNumber === 6) drawIcePillar(x, y);
        else drawFort(x, y, stageNumber === 8);
    }
}

function drawPixelTree(x, y, dark) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x - 16, y + 30, 42, 8);
    rectangle(x - 7, y + 5, 14, 31, "#5b381f");
    rectangle(x + 7, y + 8, 6, 28, "#3f2818");
    rectangle(x - 24, y - 18, 48, 30, dark ? "#1f3d32" : "#397a42");
    rectangle(x - 14, y - 30, 28, 18, dark ? "#2d5145" : "#4e9660");
    rectangle(x + 24, y - 8, 8, 18, dark ? "#172d27" : "#2f6338");
}

function drawRuins(x, y) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(x - 18, y + 25, 44, 8);
    rectangle(x - 14, y - 24, 28, 52, "#918778");
    rectangle(x - 14, y - 24, 8, 52, "#b2aa9b");
    rectangle(x + 14, y - 24, 8, 52, "#635d54");
    rectangle(x - 19, y - 31, 38, 10, "#777066");
}

function drawSwamp(x, y) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x - 24, y + 12, 48, 8);
    rectangle(x - 20, y - 2, 40, 16, "#315b38");
    rectangle(x - 12, y - 12, 24, 14, "#477c46");
    rectangle(x - 3, y - 19, 6, 8, "#84cc16");
}

function drawLavaRock(x, y) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(x - 22, y + 16, 50, 9);
    rectangle(x - 22, y - 10, 44, 28, "#3d302d");
    rectangle(x - 22, y - 10, 13, 28, "#806158");
    rectangle(x - 8, y - 2, 15, 5, "#ef4444");
}

function drawIcePillar(x, y) {
    ctx.fillStyle = "rgba(31,78,121,0.25)";
    ctx.fillRect(x - 18, y + 24, 42, 8);
    rectangle(x - 13, y - 30, 26, 58, "#99c6d8");
    rectangle(x - 13, y - 30, 8, 58, "#dff5ff");
    rectangle(x + 13, y - 30, 7, 58, "#668da3");
}

function drawFort(x, y, finalStage) {
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fillRect(x - 28, y + 24, 62, 9);
    rectangle(x - 25, y - 20, 50, 46, finalStage ? "#5d4650" : "#45405c");
    rectangle(x - 25, y - 20, 12, 46, finalStage ? "#80616a" : "#68637e");
    rectangle(x + 13, y - 20, 12, 46, "#302d42");
    rectangle(x - 31, y - 29, 62, 12, finalStage ? "#76505a" : "#59527d");
}

function drawSword() {
    if (player.swordAnim <= 0) return;
    const dir = getDirection();
    const progress = 1 - player.swordAnim / 0.18;
    const baseAngle = Math.atan2(dir.y, dir.x);
    const angle = baseAngle - 1.1 + progress * 2.2;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = "#d6d3d1";
    ctx.fillRect(8, -3, 31, 6);
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(31, -2, 8, 4);
    ctx.fillStyle = "#a16207";
    ctx.fillRect(5, -7, 5, 14);
    ctx.restore();
}

function drawPlayer() {
    if (!player) return;
    const x = Math.round(player.x);
    const y = Math.round(player.y);
    ctx.save();
    if (player.hitAnim > 0) ctx.translate(random(-3, 3), random(-2, 2));
    if (player.invincible > 0 && Math.floor(gameTime * 15) % 2 === 0) ctx.globalAlpha = 0.45;
    const bob = player.walking ? Math.round(Math.sin(player.walkPhase) * 2) : 0;
    const step = player.walking ? Math.round(Math.sin(player.walkPhase) * 4) : 0;
    if (player.spinAnim > 0) ctx.rotate((1 - player.spinAnim / 0.35) * Math.PI * 2);

    ctx.translate(x, y + bob);
    const facing = player.direction;
    // Taller characters cast slightly shorter ground shadows.
    const shadowWidth = player.defending ? 34 : 30 - Math.abs(bob);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(-shadowWidth / 2, 16, shadowWidth, 5);
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(-shadowWidth / 2 + 5, 21, shadowWidth - 10, 3);
    // shoes and legs
    ctx.fillStyle = "#4b2e20";
    ctx.fillRect(-11, 10 + step, 9, 8);
    ctx.fillRect(3, 10 - step, 9, 8);
    ctx.fillStyle = "#31547a";
    ctx.fillRect(-9, 3 + step, 7, 10);
    ctx.fillRect(3, 3 - step, 7, 10);
    // cloak
    ctx.fillStyle = "#6d28d9";
    ctx.fillRect(-14, -10, 28, 19);
    ctx.fillStyle = "#4c1d95";
    ctx.fillRect(-17, -5, 6, 18);
    // armor
    ctx.fillStyle = "#9aa4ad";
    ctx.fillRect(-11, -12, 22, 18);
    ctx.fillStyle = "#d1d5db";
    ctx.fillRect(-8, -10, 16, 5);
    ctx.fillStyle = "#6b7280";
    ctx.fillRect(6, -12, 5, 18);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(-12, -2, 24, 7);
    // arms and gloves
    ctx.fillStyle = "#c28b63";
    ctx.fillRect(-18, -8, 6, 13);
    ctx.fillRect(12, -8, 6, 13);
    ctx.fillStyle = "#334155";
    ctx.fillRect(-19, 3, 7, 5);
    ctx.fillRect(12, 3, 7, 5);
    // head and hair
    ctx.fillStyle = "#d6a77a";
    ctx.fillRect(-8, -27, 16, 15);
    ctx.fillStyle = "#4a2b20";
    ctx.fillRect(-10, -31, 20, 7);
    ctx.fillRect(-10, -27, 5, 10);
    if (facing !== "up") {
        ctx.fillStyle = "#111827";
        if (facing === "left") ctx.fillRect(-7, -22, 3, 3);
        else if (facing === "right") ctx.fillRect(4, -22, 3, 3);
        else ctx.fillRect(-5, -22, 3, 3), ctx.fillRect(3, -22, 3, 3);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    if (player.defending) {
        ctx.fillStyle = "#60a5fa";
        ctx.fillRect(13, -18, 5, 24);
        ctx.fillStyle = "#93c5fd";
        ctx.fillRect(18, -13, 10, 14);
        ctx.fillStyle = "#1d4ed8";
        ctx.fillRect(20, -10, 6, 8);
        if (player.shieldFlash > 0) {
            ctx.strokeStyle = "#dbeafe";
            ctx.lineWidth = 3;
            ctx.strokeRect(10, -21, 21, 31);
        }
    } else {
        drawSword();
    }
    ctx.restore();
}

function drawMonster(monster) {
    const x = Math.round(monster.x);
    const y = Math.round(monster.y);
    const s = monster.size;
    ctx.save();
    if (monster.hitFlash > 0) ctx.globalAlpha = 0.65;
    if (monster.hitAnim > 0) ctx.translate(random(-2, 2), random(-2, 2));
    if (monster.boss && monster.warningActive) {
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.arc(x, y, 58 + Math.sin(gameTime * 20) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    if (monster.boss) {
        drawBoss2_5D(monster, x, y);
    } else {
        monster.walkPhase += 0.016;
        const bob = Math.round(Math.sin(monster.walkPhase * 8) * 2);
        if (monster.type === "slime") {
            rectangle(x - s / 2, y - 5 + bob, s, s - 5, monster.color);
            rectangle(x - s / 2 + 4, y - 11 + bob, s - 8, 8, "#86efac");
            rectangle(x - 7, y - 2 + bob, 4, 4, "#14532d");
            rectangle(x + 4, y - 2 + bob, 4, 4, "#14532d");
        } else if (monster.type === "goblin") {
            rectangle(x - 11, y - 10 + bob, 22, 25, monster.color);
            rectangle(x - 16, y - 15 + bob, 32, 7, "#65a30d");
            rectangle(x - 20, y - 10, 8, 5, "#65a30d");
            rectangle(x + 12, y - 10, 8, 5, "#65a30d");
            rectangle(x - 7, y - 7 + bob, 4, 4, "#111827");
            rectangle(x + 4, y - 7 + bob, 4, 4, "#111827");
            rectangle(x - 11, y + 14, 7, 8, "#713f12");
            rectangle(x + 4, y + 14, 7, 8, "#713f12");
        } else {
            rectangle(x - 10, y - 15 + bob, 20, 18, "#e5e7eb");
            rectangle(x - 13, y - 21 + bob, 26, 8, "#f8fafc");
            rectangle(x - 7, y - 10 + bob, 5, 5, "#111827");
            rectangle(x + 3, y - 10 + bob, 5, 5, "#111827");
            rectangle(x - 9, y + 3, 5, 16, "#d1d5db");
            rectangle(x + 4, y + 3, 5, 16, "#d1d5db");
            rectangle(x - 15, y - 1, 5, 15, "#d1d5db");
            rectangle(x + 10, y - 1, 5, 15, "#d1d5db");
        }
    }
    ctx.restore();

    const barWidth = monster.boss ? 100 : 32;
    rectangle(x - barWidth / 2, y - monster.size / 2 - 15, barWidth, 5, "#450a0a");
    rectangle(x - barWidth / 2, y - monster.size / 2 - 15, barWidth * Math.max(0, monster.hp) / monster.maxHp, 5, "#ef4444");
}

function pixelShadow(x, y, width) {
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fillRect(x - width / 2, y + 23, width, 7);
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(x - width / 2 + 6, y + 30, width - 12, 4);
}

function drawBoss2_5D(monster, x, y) {
    const stageNumber = stage;
    pixelShadow(x, y, stageNumber === 8 ? 110 : 90);
    if (stageNumber === 1) {
        rectangle(x - 38, y - 28, 76, 58, "#365314"); rectangle(x - 30, y - 45, 60, 28, "#4d7c0f");
        rectangle(x - 56, y - 18, 24, 9, "#78350f"); rectangle(x + 32, y - 18, 24, 9, "#78350f");
        rectangle(x - 50, y - 34, 18, 25, "#8a5a32"); rectangle(x + 32, y - 34, 18, 25, "#8a5a32");
        rectangle(x - 15, y - 8, 8, 8, "#fde047"); rectangle(x + 7, y - 8, 8, 8, "#fde047");
    } else if (stageNumber === 2) {
        rectangle(x - 42, y - 18, 84, 38, "#202938"); rectangle(x - 52, y - 30, 34, 24, "#334155");
        rectangle(x - 48, y + 14, 16, 28, "#111827"); rectangle(x + 32, y + 14, 16, 28, "#111827");
        rectangle(x - 25, y + 18, 14, 24, "#1f2937"); rectangle(x + 11, y + 18, 14, 24, "#1f2937");
        rectangle(x - 44, y - 26, 8, 5, "#c4b5fd"); rectangle(x - 34, y - 26, 8, 5, "#c4b5fd");
    } else if (stageNumber === 3) {
        rectangle(x - 38, y - 34, 76, 68, "#78716c"); rectangle(x - 30, y - 48, 60, 22, "#57534e");
        rectangle(x - 64, y - 8, 32, 32, "#a8a29e"); rectangle(x + 32, y - 8, 32, 32, "#57534e");
        rectangle(x - 16, y - 18, 9, 9, "#38bdf8"); rectangle(x + 7, y - 18, 9, 9, "#38bdf8");
    } else if (stageNumber === 4) {
        ctx.fillStyle = "#65a30d"; ctx.fillRect(x - 36, y - 10, 72, 30);
        ctx.fillRect(x - 18, y - 48, 36, 45); ctx.fillStyle = "#84cc16"; ctx.fillRect(x - 12, y - 54, 24, 12);
        ctx.fillStyle = "#d946ef"; ctx.fillRect(x - 10, y - 42, 5, 5); ctx.fillRect(x + 5, y - 42, 5, 5);
        ctx.fillStyle = "#365314"; ctx.fillRect(x - 55, y + 16, 110, 18);
    } else if (stageNumber === 5) {
        rectangle(x - 34, y - 32, 68, 66, "#991b1b"); rectangle(x - 18, y - 58, 36, 30, "#ef4444");
        rectangle(x - 58, y - 32, 28, 18, "#f97316"); rectangle(x + 30, y - 32, 28, 18, "#f97316");
        rectangle(x - 10, y - 68, 8, 18, "#facc15"); rectangle(x + 3, y - 68, 8, 18, "#facc15");
        rectangle(x - 13, y - 18, 8, 8, "#fde047"); rectangle(x + 5, y - 18, 8, 8, "#fde047");
    } else if (stageNumber === 6) {
        rectangle(x - 40, y - 38, 80, 76, "#93c5fd"); rectangle(x - 30, y - 54, 60, 23, "#dbeafe");
        rectangle(x - 18, y - 12, 9, 9, "#38bdf8"); rectangle(x + 9, y - 12, 9, 9, "#38bdf8");
        rectangle(x + 38, y - 18, 15, 58, "#64748b"); rectangle(x + 48, y - 30, 36, 15, "#dbeafe");
    } else if (stageNumber === 7) {
        rectangle(x - 32, y - 38, 64, 76, "#111827"); rectangle(x - 24, y - 52, 48, 18, "#312e81");
        rectangle(x - 15, y - 18, 8, 8, "#c4b5fd"); rectangle(x + 7, y - 18, 8, 8, "#c4b5fd");
        rectangle(x - 53, y - 12, 8, 64, "#94a3b8"); rectangle(x - 61, y - 26, 24, 16, "#d1d5db");
    } else {
        rectangle(x - 48, y - 20, 96, 52, "#7f1d1d"); rectangle(x - 32, y - 52, 64, 38, "#991b1b");
        rectangle(x - 72, y - 38, 36, 22, "#450a0a"); rectangle(x + 36, y - 38, 36, 22, "#450a0a");
        rectangle(x - 26, y - 68, 18, 28, "#b91c1c"); rectangle(x + 8, y - 68, 18, 28, "#b91c1c");
        rectangle(x - 14, y - 25, 8, 8, "#fde047"); rectangle(x + 6, y - 25, 8, 8, "#fde047");
    }
}

function drawEffects() {
    for (const effect of effects) {
        if (effect.type === "shield") {
            ctx.fillStyle = effect.color;
            ctx.fillRect(Math.round(effect.x), Math.round(effect.y), 5, 5);
            continue;
        }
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
            ctx.fillStyle = "rgba(0,0,0,0.25)";
            ctx.fillRect(Math.round(p.x - 10), Math.round(p.y + 8), 20, 5);
            ctx.fillStyle = "#7f1d1d";
            ctx.fillRect(Math.round(p.x - 8), Math.round(p.y - 8), 16, 16);
            ctx.fillStyle = "#dc2626";
            ctx.fillRect(Math.round(p.x - 8), Math.round(p.y - 2), 16, 10);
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
    ctx.fillText("고대 마왕을 물리쳤다!", WIDTH / 2, 250);
    ctx.font = "16px Arial";
    ctx.fillText("이 세계의 평화가 다시 찾아왔습니다.", WIDTH / 2, 290);
    ctx.textAlign = "left";
}

function drawForegroundOcclusion() {
    if (!player) return;
    const positions = [[55, 120], [175, 85], [330, 105], [690, 120], [760, 230], [120, 390], [650, 390]];
    for (const [x, y] of positions) {
        if (player.y < y + 24) continue;
        if (stage === 1 || stage === 2) drawPixelTree(x, y, stage === 2);
        else if (stage === 3) drawRuins(x, y);
        else if (stage === 4) drawSwamp(x, y);
        else if (stage === 5) drawLavaRock(x, y);
        else if (stage === 6) drawIcePillar(x, y);
        else drawFort(x, y, stage === 8);
    }
}

function render() {
    drawBackground();
    if (!player) return;
    for (const monster of monsters) drawMonster(monster);
    drawPlayer();
    drawEffects();
    drawForegroundOcclusion();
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
