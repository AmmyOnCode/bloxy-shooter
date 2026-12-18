const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Input state
const keys = {};
let pointerActive = false;

window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    const modalOpen =
        (reviveScreen && !reviveScreen.classList.contains('hidden')) ||
        (doubleSpiresScreen && !doubleSpiresScreen.classList.contains('hidden'));
    if (e.code === 'Space' && gameOver && !modalOpen) {
        resetGame();
    }
});
window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

function movePlayerToPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    const targetX = (clientX - rect.left) * scaleX - player.width / 2;
    const targetY = (clientY - rect.top) * scaleY - player.height / 2;

    player.x = Math.max(0, Math.min(WIDTH - player.width, targetX));
    player.y = Math.max(0, Math.min(HEIGHT - player.height, targetY));
}

canvas.addEventListener('pointerdown', (e) => {
    if (gameOver) {
        const modalOpen =
            (reviveScreen && !reviveScreen.classList.contains('hidden')) ||
            (doubleSpiresScreen && !doubleSpiresScreen.classList.contains('hidden'));
        if (!modalOpen) resetGame();
        return;
    }
    pointerActive = true;
    keys['Space'] = true;
    movePlayerToPointer(e.clientX, e.clientY);
});

canvas.addEventListener('pointermove', (e) => {
    if (pointerActive && !gameOver) {
        movePlayerToPointer(e.clientX, e.clientY);
    }
});

window.addEventListener('pointerup', () => {
    if (pointerActive) {
        pointerActive = false;
        keys['Space'] = false;
    }
});

canvas.addEventListener('pointercancel', () => {
    pointerActive = false;
    keys['Space'] = false;
});

function bindControlButton(id, keyCode) {
    const btn = document.getElementById(id);
    if (!btn) return;

    const press = (e) => {
        e.preventDefault();
        if (keyCode === 'Space' && gameOver) {
            resetGame();
            return;
        }
        keys[keyCode] = true;
    };

    const release = (e) => {
        e.preventDefault();
        keys[keyCode] = false;
    };

    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
}

bindControlButton('btnUp', 'ArrowUp');
bindControlButton('btnDown', 'ArrowDown');
bindControlButton('btnLeft', 'ArrowLeft');
bindControlButton('btnRight', 'ArrowRight');
bindControlButton('btnFire', 'Space');

// Game state
let gameStarted = false;
let score = 0;
let highScore = Number(localStorage.getItem('starShooterHighScore') || 0);
let spires = Number(localStorage.getItem('starShooterSpires') || 0);
let runSpires = 0;
let lives = 3;
let gameOver = false;
let shootCooldown = 0;
let enemySpawnTimer = 0;
let boss = null;
let nextBossScore = 200;
let scoreMultiplier = 1;
let boostOffered = false;
let gamePaused = false;
let shieldTimer = 0;

const SHIPS = {
    starter: { name: 'Starter', desc: '3 Lives • Balanced', cost: 0, lives: 3, speed: 5, wingColor: '#0284c7', hullColor: '#38bdf8' },
    interceptor: { name: 'Interceptor', desc: '4 Lives • Fast Speed', cost: 100, lives: 4, speed: 7, wingColor: '#059669', hullColor: '#34d399' },
    titan: { name: 'Titan', desc: '5 Lives • Heavy Armor', cost: 250, lives: 5, speed: 6.5, wingColor: '#d97706', hullColor: '#fbbf24' },
    mythicNova: { name: 'Mythic Nova', desc: '6 Lives • 7.5 Speed (Mythic)', cost: 0, price: '₹339', robuxPrice: 399, rarity: 'mythic', lives: 6, speed: 7.5, wingColor: '#be123c', hullColor: '#fb7185' },
    galaxyOmega: { name: 'Galaxy Omega', desc: '8 Lives • 8.0 Speed (Cosmic)', cost: 0, price: '₹669', robuxPrice: 799, rarity: 'cosmic', lives: 8, speed: 8, wingColor: '#6d28d9', hullColor: '#c084fc' },
    celestialX: { name: 'Celestial X', desc: '10 Lives • 8.5 Speed (Celestial)', cost: 0, price: '₹999', robuxPrice: 1199, rarity: 'cosmic', lives: 10, speed: 8.5, wingColor: '#0284c7', hullColor: '#67e8f9' },
    voidReaper: { name: 'Void Reaper', desc: '12 Lives • 9.0 Speed (Exclusive)', cost: 0, price: '₹1,249', rarity: 'mythic', lives: 12, speed: 9, wingColor: '#312e81', hullColor: '#e879f9' }
};

const GUNS = {
    laser: { name: 'Standard Laser', desc: 'Balanced yellow bolts', cost: 0, color: '#facc15', roofColor: '#94a3b8', width: 6, height: 14, damage: 1, speedBonus: 0 },
    twinPlasma: { name: 'Twin Plasma', desc: 'Fast cyan plasma bolts', cost: 150, color: '#22d3ee', roofColor: '#06b6d4', width: 7, height: 16, damage: 1, speedBonus: 3 },
    heavyCannon: { name: 'Heavy Cannon', desc: '2x Boss damage • Wide rounds', cost: 300, color: '#fb923c', roofColor: '#ea580c', width: 10, height: 18, damage: 2, speedBonus: 1 },
    fireBlaster: { name: 'Fire Blaster', desc: 'Elemental • Fiery roof turret', cost: 200, color: '#f97316', roofColor: '#dc2626', width: 8, height: 16, damage: 1.5, speedBonus: 2 },
    iceCannon: { name: 'Ice Cannon', desc: 'Elemental • Frost crystal turret', cost: 250, color: '#7dd3fc', roofColor: '#0284c7', width: 8, height: 16, damage: 1.5, speedBonus: 3 },
    lightningRail: { name: 'Lightning Rail', desc: 'Elemental • 2x dmg • Ultra fast', cost: 350, color: '#c084fc', roofColor: '#9333ea', width: 6, height: 20, damage: 2, speedBonus: 5 },
    voidLaser: { name: 'Void Laser', desc: 'Elemental • 3x Boss dmg', cost: 500, color: '#e879f9', roofColor: '#701a75', width: 9, height: 20, damage: 3, speedBonus: 4 },
    solarFlare: { name: 'Solar Flare', desc: 'Paid • 3x dmg • Golden plasma', cost: 0, price: '₹299', robuxPrice: 299, color: '#fde047', roofColor: '#ca8a04', width: 9, height: 20, damage: 3, speedBonus: 6 },
    quantumDisruptor: { name: 'Quantum Disruptor', desc: 'Paid • 4x dmg • Hyper speed', cost: 0, price: '₹499', robuxPrice: 499, color: '#34d399', roofColor: '#059669', width: 10, height: 22, damage: 4, speedBonus: 7 },
    godlyAnnihilator: { name: 'Godly Annihilator', desc: 'Paid • 5x dmg • Ultimate cannon', cost: 0, price: '₹899', robuxPrice: 899, color: '#fb7185', roofColor: '#be123c', width: 12, height: 22, damage: 5, speedBonus: 8 }
};

const PETS = {
    none: { name: 'No Pet', desc: 'Fly solo', cost: 0, color: '#64748b', fireRate: 0, damage: 0 },
    miniBot: { name: 'Mini-Bot', desc: 'Hovering robot • Auto-shoots', cost: 200, color: '#38bdf8', fireRate: 70, damage: 1 },
    laserDrone: { name: 'Laser Drone', desc: 'Fast combat drone', cost: 400, color: '#fbbf24', fireRate: 45, damage: 1 },
    omegaPet: { name: 'Omega Mech-Pet', desc: 'Elite robot • 2x dmg bolts', cost: 650, color: '#c084fc', fireRate: 35, damage: 2 },
    cyberWolf: { name: 'Cyber Wolf-Bot', desc: 'Paid • Fast 2x dmg robo-pet', cost: 0, price: '₹249', robuxPrice: 249, color: '#22d3ee', fireRate: 30, damage: 2 },
    infernoMech: { name: 'Inferno Mech-Pet', desc: 'Paid • 3x dmg fiery robo-pet', cost: 0, price: '₹399', robuxPrice: 399, color: '#f97316', fireRate: 24, damage: 3 },
    cosmicGuardian: { name: 'Cosmic Guardian', desc: 'Paid • 4x dmg elite robo-pet', cost: 0, price: '₹699', robuxPrice: 699, color: '#e879f9', fireRate: 18, damage: 4 }
};

let ownedShips = JSON.parse(localStorage.getItem('starShooterOwnedShips') || '["starter"]');
let equippedShip = localStorage.getItem('starShooterEquippedShip') || 'starter';
let ownedGuns = JSON.parse(localStorage.getItem('starShooterOwnedGuns') || '["laser"]');
let equippedGun = localStorage.getItem('starShooterEquippedGun') || 'laser';
let ownedPets = JSON.parse(localStorage.getItem('starShooterOwnedPets') || '["none"]');
let equippedPet = localStorage.getItem('starShooterEquippedPet') || 'none';
let petShootTimer = 0;
let upgrades = JSON.parse(localStorage.getItem('starShooterUpgrades') || '{"rapid":0,"multi":0,"speed":0,"thruster":0,"hull":0}');
let gamepasses = JSON.parse(localStorage.getItem('starShooterGamepasses') || '{"doubleSpires":false,"vipShield":false}');

const player = {
    x: WIDTH / 2 - 20,
    y: HEIGHT - 70,
    width: 40,
    height: 40,
    speed: 5
};

let bullets = [];
let bossBullets = [];
let enemyBullets = [];
let enemies = [];
let stars = Array.from({ length: 60 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    size: Math.random() * 2 + 1,
    speed: Math.random() * 1.5 + 0.5
}));

const startScreen = document.getElementById('startScreen');
const playBtn = document.getElementById('playBtn');
const shopBtn = document.getElementById('shopBtn');
const shopScreen = document.getElementById('shopScreen');
const closeShopBtn = document.getElementById('closeShopBtn');
const storeBtn = document.getElementById('storeBtn');
const storeScreen = document.getElementById('storeScreen');
const closeStoreBtn = document.getElementById('closeStoreBtn');
const spiresDisplay = document.getElementById('spiresDisplay');
const shopSpiresDisplay = document.getElementById('shopSpiresDisplay');
const storeSpiresDisplay = document.getElementById('storeSpiresDisplay');
const reviveScreen = document.getElementById('reviveScreen');
const reviveSpiresDisplay = document.getElementById('reviveSpiresDisplay');
const reviveBtn = document.getElementById('reviveBtn');
const reviveDoubleSpiresBtn = document.getElementById('reviveDoubleSpiresBtn');
const skipReviveBtn = document.getElementById('skipReviveBtn');
const reviveHomeBtn = document.getElementById('reviveHomeBtn');
const boostScreen = document.getElementById('boostScreen');
const skipBoostBtn = document.getElementById('skipBoostBtn');
const doubleSpiresScreen = document.getElementById('doubleSpiresScreen');
const earnedSpiresText = document.getElementById('earnedSpiresText');
const doubleSpiresBtn = document.getElementById('doubleSpiresBtn');
const claimSpiresBtn = document.getElementById('claimSpiresBtn');
const homeBtn = document.getElementById('homeBtn');
const shipListEl = document.getElementById('shipList');
const gunListEl = document.getElementById('gunList');
const petListEl = document.getElementById('petList');
const upgradeListEl = document.getElementById('upgradeList');
const gamepassListEl = document.getElementById('gamepassList');
const premiumShipListEl = document.getElementById('premiumShipList');
const premiumGearListEl = document.getElementById('premiumGearList');
const bundleListEl = document.getElementById('bundleList');

function saveShopState() {
    localStorage.setItem('starShooterSpires', String(spires));
    localStorage.setItem('starShooterOwnedShips', JSON.stringify(ownedShips));
    localStorage.setItem('starShooterEquippedShip', equippedShip);
    localStorage.setItem('starShooterOwnedGuns', JSON.stringify(ownedGuns));
    localStorage.setItem('starShooterEquippedGun', equippedGun);
    localStorage.setItem('starShooterOwnedPets', JSON.stringify(ownedPets));
    localStorage.setItem('starShooterEquippedPet', equippedPet);
    localStorage.setItem('starShooterUpgrades', JSON.stringify(upgrades));
    localStorage.setItem('starShooterGamepasses', JSON.stringify(gamepasses));
    if (spiresDisplay) spiresDisplay.textContent = spires;
    if (shopSpiresDisplay) shopSpiresDisplay.textContent = spires;
    if (storeSpiresDisplay) storeSpiresDisplay.textContent = spires;
    if (reviveSpiresDisplay) reviveSpiresDisplay.textContent = spires;
}

function addSpires(amount) {
    runSpires += amount;
}

function renderShop() {
    saveShopState();
    if (shipListEl) {
        shipListEl.innerHTML = '';
        for (const [id, ship] of Object.entries(SHIPS)) {
            if (ship.price && !ownedShips.includes(id)) continue;
            const owned = ownedShips.includes(id);
            const equipped = equippedShip === id;
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${ship.name}</span>
                    <span class="shop-item-desc">${ship.desc}</span>
                </div>
            `;
            const btn = document.createElement('button');
            btn.className = 'shop-buy-btn' + (equipped ? ' equipped' : '');
            if (equipped) {
                btn.textContent = 'EQUIPPED';
                btn.disabled = true;
            } else if (owned) {
                btn.textContent = 'EQUIP';
                btn.onclick = () => {
                    equippedShip = id;
                    renderShop();
                };
            } else {
                btn.textContent = `SP ${ship.cost}`;
                btn.disabled = spires < ship.cost;
                btn.onclick = () => {
                    if (spires >= ship.cost) {
                        spires -= ship.cost;
                        ownedShips.push(id);
                        equippedShip = id;
                        renderShop();
                    }
                };
            }
            item.appendChild(btn);
            shipListEl.appendChild(item);
        }
    }

    if (gunListEl) {
        gunListEl.innerHTML = '';
        for (const [id, gun] of Object.entries(GUNS)) {
            if (gun.price && !ownedGuns.includes(id)) continue;
            const owned = ownedGuns.includes(id);
            const equipped = equippedGun === id;
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${gun.name}</span>
                    <span class="shop-item-desc">${gun.desc}</span>
                </div>
            `;
            const btn = document.createElement('button');
            btn.className = 'shop-buy-btn' + (equipped ? ' equipped' : '');
            if (equipped) {
                btn.textContent = 'EQUIPPED';
                btn.disabled = true;
            } else if (owned) {
                btn.textContent = 'EQUIP';
                btn.onclick = () => {
                    equippedGun = id;
                    renderShop();
                };
            } else {
                btn.textContent = `SP ${gun.cost}`;
                btn.disabled = spires < gun.cost;
                btn.onclick = () => {
                    if (spires >= gun.cost) {
                        spires -= gun.cost;
                        ownedGuns.push(id);
                        equippedGun = id;
                        renderShop();
                    }
                };
            }
            item.appendChild(btn);
            gunListEl.appendChild(item);
        }
    }

    if (petListEl) {
        petListEl.innerHTML = '';
        for (const [id, pet] of Object.entries(PETS)) {
            if (pet.price && !ownedPets.includes(id)) continue;
            const owned = ownedPets.includes(id);
            const equipped = equippedPet === id;
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${pet.name}</span>
                    <span class="shop-item-desc">${pet.desc}</span>
                </div>
            `;
            const btn = document.createElement('button');
            btn.className = 'shop-buy-btn' + (equipped ? ' equipped' : '');
            if (equipped) {
                btn.textContent = 'EQUIPPED';
                btn.disabled = true;
            } else if (owned) {
                btn.textContent = 'EQUIP';
                btn.onclick = () => {
                    equippedPet = id;
                    renderShop();
                };
            } else {
                btn.textContent = `SP ${pet.cost}`;
                btn.disabled = spires < pet.cost;
                btn.onclick = () => {
                    if (spires >= pet.cost) {
                        spires -= pet.cost;
                        ownedPets.push(id);
                        equippedPet = id;
                        renderShop();
                    }
                };
            }
            item.appendChild(btn);
            petListEl.appendChild(item);
        }
    }

    if (upgradeListEl) {
        const upgradeDefs = [
            { key: 'rapid', name: 'Rapid Fire', desc: 'Faster fire rate', baseCost: 50, max: 5 },
            { key: 'multi', name: 'Multi-Shot', desc: '+1 extra bullet', baseCost: 120, max: 3 },
            { key: 'speed', name: 'Plasma Rounds', desc: 'Faster bullet speed', baseCost: 80, max: 5 },
            { key: 'thruster', name: 'Thruster Boost', desc: '+0.8 ship movement speed', baseCost: 90, max: 5 },
            { key: 'hull', name: 'Hull Plating', desc: '+1 extra starting life', baseCost: 140, max: 3 },
            { key: 'shield', name: 'Shield Points', desc: '+1s spawn shield per level', baseCost: 110, max: 5 }
        ];
        upgradeListEl.innerHTML = '';
        for (const u of upgradeDefs) {
            const lvl = upgrades[u.key] || 0;
            const cost = u.baseCost * (lvl + 1);
            const maxed = lvl >= u.max;
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${u.name} (Lv ${lvl}/${u.max})</span>
                    <span class="shop-item-desc">${u.desc}</span>
                </div>
            `;
            const btn = document.createElement('button');
            btn.className = 'shop-buy-btn';
            if (maxed) {
                btn.textContent = 'MAXED';
                btn.disabled = true;
            } else {
                btn.textContent = `SP ${cost}`;
                btn.disabled = spires < cost;
                btn.onclick = () => {
                    if (spires >= cost) {
                        spires -= cost;
                        upgrades[u.key] = lvl + 1;
                        renderShop();
                    }
                };
            }
            item.appendChild(btn);
            upgradeListEl.appendChild(item);
        }
    }
}

function createDualPayButtons(robuxPrice, realPrice, owned, onPurchase) {
    const group = document.createElement('div');
    group.className = 'store-btn-group';

    if (owned) {
        const btn = document.createElement('button');
        btn.className = 'store-buy-btn';
        btn.textContent = 'OWNED';
        btn.disabled = true;
        group.appendChild(btn);
        return group;
    }

    const robuxIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:-2px;margin-right:3px;"><path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 3.2L18.2 8.7v6.6L12 18.8l-6.2-3.5V8.7L12 5.2zM9 9v6h6V9H9z"/></svg>`;

    if (robuxPrice) {
        const rBtn = document.createElement('button');
        rBtn.className = 'store-robux-btn';
        rBtn.innerHTML = `${robuxIcon}${robuxPrice}`;
        rBtn.onclick = () => {
            if (confirm(`Purchase with ${robuxPrice} Robux (R$)?`)) {
                onPurchase();
                renderStore();
            }
        };
        group.appendChild(rBtn);
    }

    const mBtn = document.createElement('button');
    mBtn.className = 'store-buy-btn';
    mBtn.textContent = realPrice;
    mBtn.onclick = () => {
        if (confirm(`Purchase for ${realPrice}?`)) {
            onPurchase();
            renderStore();
        }
    };

    group.appendChild(mBtn);
    return group;
}

function renderStore() {
    saveShopState();
    if (gamepassListEl) {
        const passes = [
            { key: 'doubleSpires', name: '2x Spires Gamepass', desc: 'Double all Spires earned in-game', price: '₹249', robuxPrice: 299 },
            { key: 'vipShield', name: 'VIP Auto-Shield', desc: '+2 extra starting lives every run', price: '₹249', robuxPrice: 249 },
            { key: 'vipShieldPro', name: 'VIP Auto-Shield Pro', desc: '+8 extra starting lives every run', price: '₹599', robuxPrice: 599 },
            { key: 'doubleScore', name: '2x Score Multiplier', desc: 'Permanent 2x score every run', price: '₹339' },
            { key: 'tripleScore', name: '3x Score Multiplier', desc: 'Permanent 3x score every run', price: '₹499' },
            { key: 'quadScore', name: '4x Score Multiplier', desc: 'Permanent 4x score every run', price: '₹749' },
            { key: 'tenXScore', name: '10x Score Multiplier', desc: 'Permanent 10x score every run', price: '₹1,249' },
            { key: 'bossSlayer', name: 'Boss Slayer Pass', desc: '+50% bonus Spires on boss kills', price: '₹499', robuxPrice: 599 }
        ];
        gamepassListEl.innerHTML = '';
        for (const p of passes) {
            const owned = Boolean(gamepasses[p.key]);
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${p.name}</span>
                    <span class="shop-item-desc">${p.desc}</span>
                </div>
            `;
            item.appendChild(createDualPayButtons(p.robuxPrice, p.price, owned, () => {
                gamepasses[p.key] = true;
            }));
            gamepassListEl.appendChild(item);
        }
    }

    if (premiumShipListEl) {
        premiumShipListEl.innerHTML = '';
        for (const [id, ship] of Object.entries(SHIPS)) {
            if (!ship.price) continue;
            const owned = ownedShips.includes(id);
            const item = document.createElement('div');
            item.className = 'shop-item';
            const rarityClass = ship.rarity ? `rarity-${ship.rarity}` : '';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name ${rarityClass}">${ship.name}</span>
                    <span class="shop-item-desc">${ship.desc}</span>
                </div>
            `;
            item.appendChild(createDualPayButtons(ship.robuxPrice, ship.price, owned, () => {
                ownedShips.push(id);
                equippedShip = id;
            }));
            premiumShipListEl.appendChild(item);
        }
    }

    if (premiumGearListEl) {
        premiumGearListEl.innerHTML = '';
        for (const [id, gun] of Object.entries(GUNS)) {
            if (!gun.price) continue;
            const owned = ownedGuns.includes(id);
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${gun.name}</span>
                    <span class="shop-item-desc">${gun.desc}</span>
                </div>
            `;
            item.appendChild(createDualPayButtons(gun.robuxPrice, gun.price, owned, () => {
                ownedGuns.push(id);
                equippedGun = id;
            }));
            premiumGearListEl.appendChild(item);
        }
        for (const [id, pet] of Object.entries(PETS)) {
            if (!pet.price) continue;
            const owned = ownedPets.includes(id);
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${pet.name}</span>
                    <span class="shop-item-desc">${pet.desc}</span>
                </div>
            `;
            item.appendChild(createDualPayButtons(pet.robuxPrice, pet.price, owned, () => {
                ownedPets.push(id);
                equippedPet = id;
            }));
            premiumGearListEl.appendChild(item);
        }
    }

    if (bundleListEl) {
        const bundles = [
            { name: 'Starter Pack (500 SP)', desc: 'Instant +500 Spires', price: '₹169', action: () => { spires += 500; } },
            { name: 'Pro Pack (1,500 SP)', desc: 'Instant +1,500 Spires', price: '₹419', action: () => { spires += 1500; } },
            { name: 'Whale Vault (5,000 SP)', desc: 'Exclusive • Instant +5,000 Spires', price: '₹1,099', action: () => { spires += 5000; } },
            {
                name: 'Max Out Bundle',
                desc: '+1500 SP & Max all upgrades',
                price: '₹829',
                action: () => {
                    spires += 1500;
                    upgrades = { rapid: 5, multi: 3, speed: 5, thruster: 5, hull: 3 };
                }
            },
            {
                name: 'Ultimate God Bundle',
                desc: 'Exclusive • All Guns + Max Upgrades + 3,000 SP',
                price: '₹1,699',
                action: () => {
                    spires += 3000;
                    ownedGuns = Object.keys(GUNS);
                    equippedGun = 'heavyCannon';
                    upgrades = { rapid: 5, multi: 3, speed: 5, thruster: 5, hull: 3 };
                }
            }
        ];
        bundleListEl.innerHTML = '';
        for (const b of bundles) {
            const item = document.createElement('div');
            item.className = 'shop-item';
            item.innerHTML = `
                <div class="shop-item-info">
                    <span class="shop-item-name">${b.name}</span>
                    <span class="shop-item-desc">${b.desc}</span>
                </div>
            `;
            item.appendChild(createDualPayButtons(b.robuxPrice, b.price, false, b.action));
            bundleListEl.appendChild(item);
        }
    }
}

function startGame() {
    gameStarted = true;
    if (startScreen) startScreen.classList.add('hidden');
    if (shopScreen) shopScreen.classList.add('hidden');
    resetGame();
}

if (playBtn) playBtn.addEventListener('click', startGame);
if (shopBtn) {
    shopBtn.addEventListener('click', () => {
        renderShop();
        if (shopScreen) shopScreen.classList.remove('hidden');
    });
}
if (closeShopBtn) {
    closeShopBtn.addEventListener('click', () => {
        if (shopScreen) shopScreen.classList.add('hidden');
    });
}
if (storeBtn) {
    storeBtn.addEventListener('click', () => {
        renderStore();
        if (storeScreen) storeScreen.classList.remove('hidden');
    });
}
if (closeStoreBtn) {
    closeStoreBtn.addEventListener('click', () => {
        if (storeScreen) storeScreen.classList.add('hidden');
    });
}

function triggerDeath() {
    gameOver = true;
    if (reviveScreen) {
        saveShopState();
        if (reviveSpiresDisplay) reviveSpiresDisplay.textContent = runSpires;
        if (reviveBtn) reviveBtn.disabled = false;
        reviveScreen.classList.remove('hidden');
    }
}

if (reviveBtn) {
    reviveBtn.addEventListener('click', () => {
        if (confirm('Purchase 3-Lives Revive for ₹15?')) {
            lives = 3;
            shieldTimer = 300; // 5 seconds of shield
            gameOver = false;
            enemies = [];
            bossBullets = [];
            enemyBullets = [];
            if (reviveScreen) reviveScreen.classList.add('hidden');
        }
    });
}

if (reviveDoubleSpiresBtn) {
    reviveDoubleSpiresBtn.addEventListener('click', () => {
        if (confirm(`Double your ${runSpires} SP to ${runSpires * 2} SP for ₹120?`)) {
            runSpires *= 2;
            spires += runSpires;
            runSpires = 0;
            saveShopState();
            if (reviveScreen) reviveScreen.classList.add('hidden');
        }
    });
}

if (skipReviveBtn) {
    skipReviveBtn.addEventListener('click', () => {
        if (reviveScreen) reviveScreen.classList.add('hidden');
        if (gamepasses.doubleSpires) {
            runSpires *= 2;
        }
        if (doubleSpiresScreen) {
            if (earnedSpiresText) earnedSpiresText.textContent = runSpires;
            if (doubleSpiresBtn) doubleSpiresBtn.textContent = `GET ${runSpires * 2} SP (₹120)`;
            doubleSpiresScreen.classList.remove('hidden');
        }
    });
}

if (doubleSpiresBtn) {
    doubleSpiresBtn.addEventListener('click', () => {
        if (confirm(`Double your ${runSpires} SP to ${runSpires * 2} SP for ₹120?`)) {
            spires += runSpires * 2;
            runSpires = 0;
            saveShopState();
            if (doubleSpiresScreen) doubleSpiresScreen.classList.add('hidden');
        }
    });
}

if (claimSpiresBtn) {
    claimSpiresBtn.addEventListener('click', () => {
        spires += runSpires;
        runSpires = 0;
        saveShopState();
        if (doubleSpiresScreen) doubleSpiresScreen.classList.add('hidden');
    });
}

if (reviveHomeBtn) {
    reviveHomeBtn.addEventListener('click', () => {
        spires += runSpires;
        runSpires = 0;
        saveShopState();
        gameStarted = false;
        gameOver = false;
        if (reviveScreen) reviveScreen.classList.add('hidden');
        if (startScreen) startScreen.classList.remove('hidden');
    });
}

if (homeBtn) {
    homeBtn.addEventListener('click', () => {
        spires += runSpires;
        runSpires = 0;
        saveShopState();
        gameStarted = false;
        gameOver = false;
        if (doubleSpiresScreen) doubleSpiresScreen.classList.add('hidden');
        if (startScreen) startScreen.classList.remove('hidden');
    });
}

document.querySelectorAll('.boost-buy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        const mult = Number(btn.dataset.mult);
        const price = btn.dataset.price;
        if (confirm(`Purchase ${mult}x Score Multiplier for ${price}?`)) {
            scoreMultiplier = Math.max(scoreMultiplier, mult);
            gamePaused = false;
            if (boostScreen) boostScreen.classList.add('hidden');
        }
    });
});

if (skipBoostBtn) {
    skipBoostBtn.addEventListener('click', () => {
        gamePaused = false;
        if (boostScreen) boostScreen.classList.add('hidden');
    });
}

saveShopState();

function resetGame() {
    if (runSpires > 0) {
        spires += runSpires;
        saveShopState();
    }
    const ship = SHIPS[equippedShip] || SHIPS.starter;
    score = 0;
    runSpires = 0;
    lives = ship.lives + (upgrades.hull || 0) + (gamepasses.vipShield ? 2 : 0) + (gamepasses.vipShieldPro ? 8 : 0);
    shieldTimer = 180 + (upgrades.shield || 0) * 60; // 3s base + Shield Points
    player.speed = ship.speed + (upgrades.thruster || 0) * 0.8;
    gameOver = false;
    bullets = [];
    bossBullets = [];
    enemyBullets = [];
    enemies = [];
    boss = null;
    nextBossScore = 200;
    scoreMultiplier = gamepasses.tenXScore ? 10 : gamepasses.quadScore ? 4 : gamepasses.tripleScore ? 3 : gamepasses.doubleScore ? 2 : 1;
    boostOffered = false;
    gamePaused = false;
    player.x = WIDTH / 2 - player.width / 2;
    player.y = HEIGHT - 70;
}

function getBulletCount() {
    return Math.min(6, 1 + (upgrades.multi || 0) + Math.floor(score / 150));
}

function getShootCooldown() {
    const base = 20 - (upgrades.rapid || 0) * 2;
    return Math.max(5, Math.round(base - score * 0.04));
}

function getBulletSpeed() {
    const base = 11 + (upgrades.speed || 0) * 2;
    return base + Math.min(12, score * 0.02);
}

function spawnBoss() {
    const tier = Math.floor(nextBossScore / 200);
    const bossTypes = [
        { name: 'DREADNOUGHT', color: '#7e22ce', core: '#a855f7', speedX: 2.5, spread: 1, fireRate: 50 },
        { name: 'VIPER QUEEN', color: '#9f1239', core: '#f43f5e', speedX: 3.5, spread: 3, fireRate: 42 },
        { name: 'OMEGA CORE', color: '#0369a1', core: '#38bdf8', speedX: 4.2, spread: 5, fireRate: 35 }
    ];
    const type = bossTypes[(tier - 1) % bossTypes.length];
    const maxHp = 18 + tier * 8;
    boss = {
        x: WIDTH / 2 - 48,
        y: 50,
        width: 96,
        height: 64,
        speedX: type.speedX,
        hp: maxHp,
        maxHp,
        shootTimer: 0,
        name: type.name,
        color: type.color,
        core: type.core,
        spread: type.spread,
        fireRate: type.fireRate
    };
}

function addScore(points) {
    score += points * scoreMultiplier;
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('starShooterHighScore', String(highScore));
    }
    if (!boostOffered && score >= 100 && !gameOver) {
        boostOffered = true;
        gamePaused = true;
        if (boostScreen) boostScreen.classList.remove('hidden');
    }
}

function getSpeedMultiplier() {
    return 1 + score * 0.008;
}

function spawnEnemy() {
    const size = 32;
    const mult = getSpeedMultiplier();
    enemies.push({
        x: Math.random() * (WIDTH - size),
        y: -size,
        width: size,
        height: size,
        speed: (2.2 + Math.random() * 2.2) * mult,
        shootTimer: Math.floor(Math.random() * 60)
    });
}

function rectsCollide(a, b) {
    return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    );
}

function update() {
    const mult = getSpeedMultiplier();

    // Scroll background stars
    for (const star of stars) {
        star.y += star.speed * mult;
        if (star.y > HEIGHT) {
            star.y = 0;
            star.x = Math.random() * WIDTH;
        }
    }

    if (!gameStarted || gameOver || gamePaused) return;

    if (shieldTimer > 0) shieldTimer--;

    // Player movement
    if ((keys['ArrowLeft'] || keys['KeyA']) && player.x > 0) {
        player.x -= player.speed;
    }
    if ((keys['ArrowRight'] || keys['KeyD']) && player.x + player.width < WIDTH) {
        player.x += player.speed;
    }
    if ((keys['ArrowUp'] || keys['KeyW']) && player.y > 0) {
        player.y -= player.speed;
    }
    if ((keys['ArrowDown'] || keys['KeyS']) && player.y + player.height < HEIGHT) {
        player.y += player.speed;
    }

    // Shooting (bullet count, rate, speed, and gun type)
    if (shootCooldown > 0) shootCooldown--;
    if (keys['Space'] && shootCooldown === 0) {
        const gun = GUNS[equippedGun] || GUNS.laser;
        const count = getBulletCount();
        const bulletSpeed = getBulletSpeed() + gun.speedBonus;
        const spacing = 12;
        const startX = player.x + player.width / 2 - ((count - 1) * spacing) / 2 - gun.width / 2;
        for (let i = 0; i < count; i++) {
            bullets.push({
                x: startX + i * spacing,
                y: player.y - 10,
                width: gun.width,
                height: gun.height,
                speed: bulletSpeed,
                damage: gun.damage,
                color: gun.color
            });
        }
        shootCooldown = getShootCooldown();
    }

    // Pet auto-shooting
    const pet = PETS[equippedPet];
    if (pet && pet.fireRate > 0) {
        petShootTimer++;
        if (petShootTimer >= pet.fireRate) {
            const px = player.x + player.width + 12;
            const py = player.y + 10;
            bullets.push({
                x: px - 2,
                y: py - 8,
                width: 4,
                height: 12,
                speed: 12,
                damage: pet.damage,
                color: pet.color
            });
            petShootTimer = 0;
        }
    }

    // Update bullets
    bullets = bullets.filter((b) => {
        b.y -= b.speed;
        return b.y + b.height > 0;
    });

    // Spawn boss every 200 score
    if (!boss && score >= nextBossScore) {
        spawnBoss();
        nextBossScore += 200;
    }

    // Update boss
    if (boss) {
        boss.x += boss.speedX;
        if (boss.x <= 0 || boss.x + boss.width >= WIDTH) {
            boss.speedX *= -1;
        }

        if (shieldTimer === 0 && rectsCollide(player, boss)) {
            lives--;
            if (lives <= 0) {
                triggerDeath();
            }
        }

        // Boss shoots large rounds (1, 3, or 5-way spread)
        boss.shootTimer++;
        if (boss.shootTimer >= boss.fireRate) {
            const count = boss.spread || 1;
            const mid = (count - 1) / 2;
            for (let k = 0; k < count; k++) {
                bossBullets.push({
                    x: boss.x + boss.width / 2 - 7,
                    y: boss.y + boss.height,
                    width: 14,
                    height: 14,
                    speed: 4.8,
                    vx: (k - mid) * 1.4
                });
            }
            boss.shootTimer = 0;
        }

        for (let j = bullets.length - 1; j >= 0; j--) {
            if (rectsCollide(bullets[j], boss)) {
                const dmg = bullets[j].damage || 1;
                bullets.splice(j, 1);
                boss.hp -= dmg;
                if (boss.hp <= 0) {
                    boss = null;
                    addScore(50);
                    addSpires(25);
                    break;
                }
            }
        }
    }

    // Update boss bullets
    for (let i = bossBullets.length - 1; i >= 0; i--) {
        const bb = bossBullets[i];
        bb.y += bb.speed;
        bb.x += bb.vx || 0;
        if (bb.y > HEIGHT || bb.x < -20 || bb.x > WIDTH + 20) {
            bossBullets.splice(i, 1);
            continue;
        }
        if (shieldTimer === 0 && rectsCollide(bb, player)) {
            bossBullets.splice(i, 1);
            lives--;
            if (lives <= 0) {
                triggerDeath();
            }
        }
    }

    // Update enemy bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const eb = enemyBullets[i];
        eb.y += eb.speed;
        if (eb.y > HEIGHT) {
            enemyBullets.splice(i, 1);
            continue;
        }
        if (shieldTimer === 0 && rectsCollide(eb, player)) {
            enemyBullets.splice(i, 1);
            lives--;
            if (lives <= 0) {
                triggerDeath();
            }
        }
    }

    // Spawn enemies faster as score increases
    enemySpawnTimer++;
    const spawnInterval = Math.max(14, 45 - Math.floor(score / 25) * 3);
    if (enemySpawnTimer >= spawnInterval) {
        spawnEnemy();
        enemySpawnTimer = 0;
    }

    // Update enemies & collisions
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        enemy.y += enemy.speed;

        // Off-screen
        if (enemy.y > HEIGHT) {
            enemies.splice(i, 1);
            continue;
        }

        // Enemy shoots bullets
        enemy.shootTimer++;
        if (enemy.shootTimer >= 85) {
            enemyBullets.push({
                x: enemy.x + enemy.width / 2 - 3,
                y: enemy.y + enemy.height,
                width: 6,
                height: 12,
                speed: 5
            });
            enemy.shootTimer = 0;
        }

        // Hit player
        if (shieldTimer === 0 && rectsCollide(player, enemy)) {
            enemies.splice(i, 1);
            lives--;
            if (lives <= 0) {
                triggerDeath();
            }
            continue;
        }

        // Hit by bullet
        for (let j = bullets.length - 1; j >= 0; j--) {
            if (rectsCollide(bullets[j], enemy)) {
                bullets.splice(j, 1);
                enemies.splice(i, 1);
                addScore(10);
                addSpires(2);
                break;
            }
        }
    }
}

function drawStuds(x, y, cols, rows, spacing = 7, radius = 1.6) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            ctx.beginPath();
            ctx.arc(x + c * spacing, y + r * spacing, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawPlayer() {
    const cx = player.x + player.width / 2;
    const cy = player.y + player.height / 2;
    const ship = SHIPS[equippedShip] || SHIPS.starter;

    // Dual Roblox-style thruster flames
    const flicker = Math.random() * 6;
    ctx.fillStyle = '#f97316';
    for (const offset of [-7, 7]) {
        ctx.beginPath();
        ctx.moveTo(cx + offset - 3, player.y + player.height - 2);
        ctx.lineTo(cx + offset + 3, player.y + player.height - 2);
        ctx.lineTo(cx + offset, player.y + player.height + 9 + flicker);
        ctx.closePath();
        ctx.fill();
    }

    // Armored wings with metallic gradient
    const wingGrad = ctx.createLinearGradient(player.x, player.y, player.x + player.width, player.y + player.height);
    wingGrad.addColorStop(0, ship.wingColor);
    wingGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, player.y + 8);
    ctx.lineTo(player.x + player.width, player.y + player.height - 4);
    ctx.lineTo(player.x + player.width - 6, player.y + player.height);
    ctx.lineTo(cx, player.y + player.height - 8);
    ctx.lineTo(player.x + 6, player.y + player.height);
    ctx.lineTo(player.x, player.y + player.height - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main blocky Roblox-style fuselage
    const hullGrad = ctx.createLinearGradient(cx - 10, player.y, cx + 10, player.y + player.height);
    hullGrad.addColorStop(0, ship.hullColor);
    hullGrad.addColorStop(1, ship.wingColor);
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(cx, player.y);
    ctx.lineTo(cx + 10, player.y + 12);
    ctx.lineTo(cx + 10, player.y + player.height - 4);
    ctx.lineTo(cx - 10, player.y + player.height - 4);
    ctx.lineTo(cx - 10, player.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stud texture on fuselage
    drawStuds(cx - 3.5, player.y + 22, 2, 2);

    // Glowing cockpit visor
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 3, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.ellipse(cx - 1.5, cy - 5, 1.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Roof-mounted elemental gun visual
    const gun = GUNS[equippedGun] || GUNS.laser;
    ctx.fillStyle = gun.roofColor || '#94a3b8';
    ctx.fillRect(cx - 4, player.y + 10, 8, 9);
    ctx.fillStyle = gun.color;
    ctx.fillRect(cx - 2, player.y + 2, 4, 10);

    // Robot Pet hovering beside ship
    const pet = PETS[equippedPet];
    if (pet && pet.fireRate > 0) {
        const hover = Math.sin(Date.now() * 0.008) * 4;
        const px = player.x + player.width + 14;
        const py = player.y + 14 + hover;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = pet.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px - 8, py - 8, 16, 16, 4);
        ctx.fill();
        ctx.stroke();
        // Robot eye visor
        ctx.fillStyle = pet.color;
        ctx.fillRect(px - 5, py - 3, 10, 4);
        // Antenna
        ctx.beginPath();
        ctx.moveTo(px, py - 8);
        ctx.lineTo(px, py - 13);
        ctx.stroke();
    }

    // Active Shield bubble
    if (shieldTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, player.width * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}

function drawEnemy(e) {
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;

    // Armored wings
    ctx.fillStyle = '#881337';
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y + 4);
    ctx.lineTo(e.x + e.width, e.y + 4);
    ctx.lineTo(cx + 7, e.y + e.height - 6);
    ctx.lineTo(cx - 7, e.y + e.height - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main hull
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(cx, e.y + e.height);
    ctx.lineTo(cx + 8, e.y + 6);
    ctx.lineTo(cx, e.y);
    ctx.lineTo(cx - 8, e.y + 6);
    ctx.closePath();
    ctx.fill();

    drawStuds(cx - 3.5, e.y + 8, 2, 1, 7, 1.3);

    // Cockpit
    ctx.fillStyle = '#fecdd3';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 3.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawBoss(b) {
    const cx = b.x + b.width / 2;

    // Outer armored wings with metallic gradient
    const bossGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.width, b.y + b.height);
    bossGrad.addColorStop(0, b.color || '#7e22ce');
    bossGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bossGrad;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + 10);
    ctx.lineTo(b.x + b.width, b.y + 10);
    ctx.lineTo(b.x + b.width - 12, b.y + b.height - 8);
    ctx.lineTo(b.x + 12, b.y + b.height - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Roblox stud plating on wings
    drawStuds(b.x + 14, b.y + 16, 3, 2, 8, 1.8);
    drawStuds(b.x + b.width - 32, b.y + 16, 3, 2, 8, 1.8);

    // Core hull
    ctx.fillStyle = b.core || '#a855f7';
    ctx.beginPath();
    ctx.moveTo(cx, b.y + b.height);
    ctx.lineTo(cx + 24, b.y + 14);
    ctx.lineTo(cx, b.y);
    ctx.lineTo(cx - 24, b.y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing energy core
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, b.y + b.height / 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2, b.y + b.height / 2 - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Health bar & name
    const barW = b.width;
    const barH = 6;
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.name || 'BOSS', cx, b.y - 16);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(b.x, b.y - 12, barW, barH);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(b.x, b.y - 12, barW * (b.hp / b.maxHp), barH);
}

function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    // Stars
    ctx.fillStyle = '#94a3b8';
    for (const star of stars) {
        ctx.fillRect(star.x, star.y, star.size, star.size);
    }

    // Bullets (glowing tapered energy bolts)
    for (const b of bullets) {
        const cx = b.x + b.width / 2;
        ctx.save();
        ctx.shadowColor = b.color || '#facc15';
        ctx.shadowBlur = 10;
        ctx.fillStyle = b.color || '#facc15';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.width, b.height, b.width / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(cx - b.width * 0.22, b.y + 2, b.width * 0.44, b.height - 4, 2);
        ctx.fill();
        ctx.restore();
    }

    // Enemy bullets (glowing plasma darts)
    for (const eb of enemyBullets) {
        const cx = eb.x + eb.width / 2;
        ctx.save();
        ctx.shadowColor = '#fb7185';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.roundRect(eb.x, eb.y, eb.width, eb.height, eb.width / 2);
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.roundRect(cx - 1.5, eb.y + 2, 3, eb.height - 4, 1.5);
        ctx.fill();
        ctx.restore();
    }

    // Boss bullets (large rounds)
    for (const bb of bossBullets) {
        const r = bb.width / 2;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(bb.x + r, bb.y + r, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(bb.x + r, bb.y + r, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
    }

    // Enemies
    for (const e of enemies) {
        drawEnemy(e);
    }

    // Boss
    if (boss) {
        drawBoss(boss);
    }

    // Player
    if (gameStarted && !gameOver) {
        drawPlayer();
    }

    // HUD bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 0, WIDTH, 56);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(WIDTH, 56);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE ${score}  •  BEST ${highScore}`, 14, 24);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`SP ${runSpires}`, 14, 44);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${'♥ '.repeat(lives).trim()}`, WIDTH - 14, 26);

    // Game Over overlay
    if (gameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 32px system-ui, sans-serif';
        ctx.fillText('GAME OVER', WIDTH / 2, HEIGHT / 2 - 20);

        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText(`Final Score: ${score}`, WIDTH / 2, HEIGHT / 2 + 15);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('Press SPACE to restart', WIDTH / 2, HEIGHT / 2 + 50);
    }
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

gameLoop();
