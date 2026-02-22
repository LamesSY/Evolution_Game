export class Entity {
    constructor(x, y, radius, color) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.color = color;
        this.vx = 0;
        this.vy = 0;
        this.speed = 0;
        this.hp = 1;
        this.maxHp = 1;
        this.atk = 0;
        this.isDead = false;
    }
    update(dt) {
        if (this.vx !== 0 || this.vy !== 0) {
            const mag = Math.hypot(this.vx, this.vy);
            this.x += (this.vx / mag) * this.speed * dt;
            this.y += (this.vy / mag) * this.speed * dt;
        }
    }
    draw(ctx) {
        if (this.isDead) return;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.closePath();

        // Draw health bar
        if (this.maxHp > 1 && this.hp > 0) {
            ctx.fillStyle = 'red';
            ctx.fillRect(this.x - this.radius, this.y - this.radius - 6, this.radius * 2, 4);
            ctx.fillStyle = 'green';
            const pct = Math.max(0, this.hp / this.maxHp);
            ctx.fillRect(this.x - this.radius, this.y - this.radius - 6, this.radius * 2 * pct, 4);
        }
    }
}

export class Resource extends Entity {
    constructor(x, y, type) {
        const isEP = type === 'ep';
        super(x, y, isEP ? 4 : 8, isEP ? '#22c55e' : '#eab308');
        this.resType = type; // 'ep' or 'card'
    }
    draw(ctx) {
        if (this.isDead) return;
        if (this.resType === 'ep') {
            super.draw(ctx);
        } else {
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - this.radius);
            ctx.lineTo(this.x + this.radius, this.y);
            ctx.lineTo(this.x, this.y + this.radius);
            ctx.lineTo(this.x - this.radius, this.y);
            ctx.fillStyle = this.color;
            ctx.fill();
            ctx.stroke();
            ctx.closePath();
        }
    }
}

export class PlayerUnit extends Entity {
    constructor(x, y) {
        super(x, y, 6, '#3b82f6');
        this.hp = 25;
        this.maxHp = 25;
        this.atk = 3;
        this.speed = 120; // 120 px/sec (~2/frame at 60fps)
        this.attackTimer = 0;
        this.aiType = 'default';
        this.stageResourceEaten = 0;
    }

    findTarget(resources, enemies) {
        const findClosest = (arr) => {
            let t = null, md = Infinity;
            arr.forEach(it => {
                if (it.isDead) return;
                const d = Math.hypot(this.x - it.x, this.y - it.y);
                if (d < md) { md = d; t = it; }
            });
            return t;
        };

        if (this.aiType === 'gatherer') return findClosest(resources);
        if (this.aiType === 'assassin') {
            let t = null, minHp = Infinity;
            enemies.forEach(e => {
                if (!e.isDead && e.hp < minHp) { minHp = e.hp; t = e; }
            });
            if (t) return t;
        }

        // Default: prioritize resources, then enemies
        const res = findClosest(resources);
        if (res) return res;
        return findClosest(enemies);
    }

    update(dt, resources, enemies) {
        if (this.isDead) return;
        const target = this.findTarget(resources, enemies);
        if (target) {
            this.vx = target.x - this.x;
            this.vy = target.y - this.y;
        } else {
            this.vx = 0;
            this.vy = 0;
        }
        super.update(dt);
    }
}

export class EnemyUnit extends Entity {
    constructor(x, y, type = "normal") {
        let r = 8, hp = 20, speed = 90, atk = 3;
        if (type === 'weak') { hp = 10; r = 5; speed = 30; atk = 1; }
        if (type === 'boss') { r = 32; hp = 150; speed = 60; atk = 8; }

        super(x, y, r, '#ef4444');
        this.hp = hp;
        this.maxHp = hp;
        this.atk = atk;
        this.speed = speed;
        this.type = type;
    }

    update(dt, players) {
        if (this.isDead) return;
        let target = null;
        let md = Infinity;

        if (this.type === 'boss') {
            let ax = 0, ay = 0, c = 0;
            players.forEach(p => { if (!p.isDead) { ax += p.x; ay += p.y; c++; } });
            if (c > 0) {
                this.vx = (ax / c) - this.x;
                this.vy = (ay / c) - this.y;
            } else {
                this.vx = 0; this.vy = 0;
            }
        } else {
            players.forEach(p => {
                if (p.isDead) return;
                const d = Math.hypot(this.x - p.x, this.y - p.y);
                if (d < md) { md = d; target = p; }
            });
            if (target) {
                this.vx = target.x - this.x;
                this.vy = target.y - this.y;
            } else {
                this.vx = 0; this.vy = 0;
            }
        }
        super.update(dt);
    }
}
