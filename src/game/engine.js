import { PlayerUnit, EnemyUnit, Resource } from './entities.js';

export class GameEngine {
    constructor(canvas, onStateUpdate) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.onStateUpdate = onStateUpdate;
        this.width = canvas.width;
        this.height = canvas.height;

        this.players = [];
        this.enemies = [];
        this.resources = [];

        this.stage = 1;
        this.phase = 'A'; // 'A' or 'B'
        this.ep = 0;
        this.cards = [];
        this.initialPlayerCount = 0;
        this.deck = []; // Full deck from config

        this.lastTime = 0;
        this.reqId = null;
        this.attackCooldownTimer = 0;
    }

    init(cardsConfig) {
        this.deck = cardsConfig;
        this.stage = 1;
        this.ep = 10; // Start with some EP
        this.cards = Array.from({ length: 3 }, () => this.drawRandomCard());

        // Initial players
        this.spawnPlayers(10);
        this.prepareStage();
    }

    drawRandomCard() {
        if (this.deck.length === 0) return null;
        return this.deck[Math.floor(Math.random() * this.deck.length)];
    }

    spawnPlayers(count) {
        for (let i = 0; i < count; i++) {
            const x = this.width / 2 + (Math.random() * 40 - 20);
            const y = this.height - 50 + (Math.random() * 20 - 10);
            this.players.push(new PlayerUnit(x, y));
        }
    }

    prepareStage() {
        this.phase = 'A';
        this.resources = [];
        this.enemies = [];

        // Dynamic Enemy Scaling (User Request: total enemy count > players by 30%)
        let currentPlayerCount = this.players.filter(p => !p.isDead).length;
        if (currentPlayerCount === 0) currentPlayerCount = 10; // Fallback for very first spawn logic if players aren't filtered yet
        const targetTotalEnemies = Math.ceil(currentPlayerCount * 1.3);

        let epRes = 0, cardRes = 0;
        let weakEnemy = 0, normalEnemy = 0, bossEnemy = 0;

        // Still keep some flavor of stages, but scale the numbers to match the target.
        if (this.stage === 1) {
            epRes = 14; cardRes = 1;
            weakEnemy = targetTotalEnemies;
        }
        else if (this.stage === 2) {
            epRes = 7; cardRes = 1;
            weakEnemy = Math.floor(targetTotalEnemies * 0.5);
            normalEnemy = targetTotalEnemies - weakEnemy;
        }
        else if (this.stage === 3) {
            epRes = 8;
            normalEnemy = targetTotalEnemies;
        }
        else if (this.stage >= 4) {
            epRes = 3; cardRes = 1;
            bossEnemy = 1;
            normalEnemy = Math.max(0, targetTotalEnemies - 4); // Boss counts roughly as 4 normal enemies for ratio balance
        }

        const rx = () => Math.random() * (this.width - 40) + 20;
        const ry = () => Math.random() * (this.height / 2); // Spawn top half

        for (let i = 0; i < epRes; i++) this.resources.push(new Resource(rx(), ry(), 'ep'));
        for (let i = 0; i < cardRes; i++) this.resources.push(new Resource(rx(), ry(), 'card'));

        for (let i = 0; i < weakEnemy; i++) this.enemies.push(new EnemyUnit(rx(), ry(), 'weak'));
        for (let i = 0; i < normalEnemy; i++) this.enemies.push(new EnemyUnit(rx(), ry(), 'normal'));
        for (let i = 0; i < bossEnemy; i++) this.enemies.push(new EnemyUnit(rx(), 50, 'boss'));

        this.initialPlayerCount = this.players.filter(p => !p.isDead).length;
        this.notifyUI();
        this.draw(); // render initial state
    }

    startPhaseB() {
        if (this.phase === 'B') return;
        this.phase = 'B';
        this.lastTime = performance.now();
        this.reqId = requestAnimationFrame((ts) => this.loop(ts));
        this.notifyUI();
    }

    applyGlobalBuff(card) {
        console.log("Applying buff:", card.CardName);
        this.ep -= parseInt(card.Cost, 10);
        this.players.forEach(p => {
            if (p.isDead) return;
            if (card.AIType) p.aiType = card.AIType;
            p.color = card.Color;

            const statsStr = card.StatsModifier || "";
            const stats = statsStr.split(',').map(s => s.trim());
            stats.forEach(mod => {
                if (mod.startsWith("HP+")) {
                    const val = parseInt(mod.replace("HP+", ""), 10);
                    p.maxHp += val; p.hp += val;
                } else if (mod.startsWith("Speed+")) {
                    p.speed += parseInt(mod.replace("Speed+", ""), 10) * 20;
                } else if (mod.startsWith("Speed-")) {
                    p.speed -= parseInt(mod.replace("Speed-", ""), 10) * 10;
                } else if (mod.startsWith("ATK+")) {
                    p.atk += parseInt(mod.replace("ATK+", ""), 10);
                } else if (mod === "HP_half") {
                    p.hp = Math.max(1, p.hp / 2);
                }
            });
        });
        // For clone logic
        if (card.AIType === 'clone') {
            const current = this.players.filter(p => !p.isDead);
            current.forEach(p => {
                const clone = new PlayerUnit(p.x, p.y);
                Object.assign(clone, p);
                this.players.push(clone);
            });
            this.initialPlayerCount = this.players.length;
        }

        this.notifyUI();
        this.draw();
    }

    loop(timestamp) {
        if (this.phase !== 'B') return;
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
        this.lastTime = timestamp;

        this.update(dt);
        this.draw();

        this.checkWinCondition();

        if (this.phase === 'B') {
            this.reqId = requestAnimationFrame((ts) => this.loop(ts));
        }
    }

    update(dt) {
        this.players = this.players.filter(p => !p.isDead);
        this.enemies = this.enemies.filter(e => !e.isDead);
        this.resources = this.resources.filter(r => !r.isDead);

        this.attackCooldownTimer -= dt;
        const canAttack = this.attackCooldownTimer <= 0;
        if (canAttack) this.attackCooldownTimer = 0.5; // Attack twice a second

        this.players.forEach(p => p.update(dt, this.resources, this.enemies));
        this.enemies.forEach(e => e.update(dt, this.players));

        // Collision Detection (Distance < R1 + R2)
        // 1. Players eating resources
        this.players.forEach(p => {
            this.resources.forEach(r => {
                if (r.isDead) return;
                const d = Math.hypot(p.x - r.x, p.y - r.y);
                if (d < p.radius + r.radius) {
                    r.isDead = true;
                    if (r.resType === 'ep') {
                        this.ep += 1;
                        p.stageResourceEaten += 1;
                        // In-game reproduction
                        if (p.stageResourceEaten >= 3) {
                            p.stageResourceEaten = 0;
                            const newP = new PlayerUnit(p.x, p.y);
                            Object.assign(newP, p); // inherit colors, AI, etc
                            newP.stageResourceEaten = 0;
                            this.players.push(newP);
                        }
                    } else if (r.resType === 'card') {
                        const newCard = this.drawRandomCard();
                        if (newCard) this.cards.push(newCard);
                    }
                    this.notifyUI();
                }
            });
        });

        // 2. Players attacking Enemies
        this.players.forEach(p => {
            this.enemies.forEach(e => {
                const d = Math.hypot(p.x - e.x, p.y - e.y);
                if (d < p.radius + e.radius) {
                    // Push apart a bit
                    const overlap = p.radius + e.radius - d;
                    const pushX = ((p.x - e.x) / d) * overlap * 0.5;
                    const pushY = ((p.y - e.y) / d) * overlap * 0.5;
                    p.x += pushX; p.y += pushY;
                    e.x -= pushX; e.y -= pushY;

                    // Combat
                    if (canAttack) {
                        e.hp -= p.atk;
                        p.hp -= e.atk;
                        if (e.hp <= 0) e.isDead = true;
                        if (p.hp <= 0) p.isDead = true;
                    }
                }
            });
        });

        // 3. Player-Player repulsion (Volume Collision)
        for (let i = 0; i < this.players.length; i++) {
            for (let j = i + 1; j < this.players.length; j++) {
                const p1 = this.players[i];
                const p2 = this.players[j];
                const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
                if (d < p1.radius + p2.radius && d > 0) {
                    const overlap = p1.radius + p2.radius - d;
                    const pushX = ((p1.x - p2.x) / d) * overlap * 0.5;
                    const pushY = ((p1.y - p2.y) / d) * overlap * 0.5;
                    p1.x += pushX; p1.y += pushY;
                    p2.x -= pushX; p2.y -= pushY;
                }
            }
        }

        // 4. Enemy-Enemy repulsion (Volume Collision)
        for (let i = 0; i < this.enemies.length; i++) {
            for (let j = i + 1; j < this.enemies.length; j++) {
                const e1 = this.enemies[i];
                const e2 = this.enemies[j];
                const d = Math.hypot(e1.x - e2.x, e1.y - e2.y);
                if (d < e1.radius + e2.radius && d > 0) {
                    const overlap = e1.radius + e2.radius - d;
                    const pushX = ((e1.x - e2.x) / d) * overlap * 0.5;
                    const pushY = ((e1.y - e2.y) / d) * overlap * 0.5;
                    e1.x += pushX; e1.y += pushY;
                    e2.x -= pushX; e2.y -= pushY;
                }
            }
        }

        // Boundary constraints
        this.players.concat(this.enemies).forEach(p => {
            p.x = Math.max(p.radius, Math.min(this.width - p.radius, p.x));
            p.y = Math.max(p.radius, Math.min(this.height - p.radius, p.y));
        });
    }

    draw() {
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.resources.forEach(r => r.draw(this.ctx));
        this.enemies.forEach(e => e.draw(this.ctx));
        this.players.forEach(p => p.draw(this.ctx));
    }

    checkWinCondition() {
        const pc = this.players.length;
        const ec = this.enemies.length;
        const rc = this.resources.length;

        if (pc === 0) {
            this.phase = 'GameOver';
            this.notifyUI();
            return;
        }

        const total = pc + ec;
        const pct = pc / total;

        // Stage 4 Boss check
        let canWin = pct >= 0.7 && rc === 0;
        if (this.stage >= 4) {
            const hasBoss = this.enemies.some(e => e.type === 'boss');
            if (hasBoss) canWin = false;
        }

        if (canWin) {
            this.phase = 'A'; // Prepare for next stage

            // Ecological Collapse (Wipe remaining enemies and reward EP)
            this.enemies.forEach(e => {
                e.isDead = true;
                this.ep += 1;
            });

            // Settlement Reproduction
            const survivalRate = pc / this.initialPlayerCount;
            const reward = Math.floor(survivalRate * 5);
            this.ep += reward;

            if (survivalRate >= 0.8) {
                const c = this.drawRandomCard();
                if (c) this.cards.push(c);
            }

            // Ecological Bonus Spawn
            const bonusCount = Math.floor(pc * Math.min(survivalRate, 2.0));

            // Find geometric center
            let ax = 0, ay = 0;
            this.players.forEach(p => { ax += p.x; ay += p.y; });
            ax /= pc; ay /= pc;

            // Random unit template
            const template = this.players[0] || new PlayerUnit(ax, ay);

            for (let i = 0; i < bonusCount; i++) {
                const newP = new PlayerUnit(ax + (Math.random() * 40 - 20), ay + (Math.random() * 40 - 20));
                Object.assign(newP, template);
                newP.x = ax + (Math.random() * 40 - 20);
                newP.y = ay + (Math.random() * 40 - 20);
                newP.stageResourceEaten = 0;
                this.players.push(newP);
            }

            this.stage += 1;
            this.notifyUI();

            setTimeout(() => {
                if (this.phase === 'A') {
                    this.prepareStage();
                }
            }, 2000);
        }
    }

    notifyUI() {
        if (this.onStateUpdate) {
            this.onStateUpdate({
                stage: this.stage,
                phase: this.phase,
                ep: this.ep,
                cards: [...this.cards],
                playerCount: this.players.length,
                initialCount: this.initialPlayerCount
            });
        }
    }

    cleanUp() {
        if (this.reqId) cancelAnimationFrame(this.reqId);
    }
}
