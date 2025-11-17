import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const scene = new THREE.Scene();

// Skybox
const loaderCube = new THREE.CubeTextureLoader();
const skyboxTexture = loaderCube.load([
    'skybox/px.png', 'skybox/nx.png',
    'skybox/py.png', 'skybox/ny.png',
    'skybox/pz.png', 'skybox/nz.png'
]);
scene.background = skyboxTexture;

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setAnimationLoop(animate);
document.body.appendChild(renderer.domElement);

import { VRButton } from 'three/addons/webxr/VRButton.js';
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType( 'local' );
document.body.appendChild( VRButton.createButton( renderer ) );

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableRotate = false;
controls.enablePan = false;
controls.enableZoom = false;

/* ===========================
   🔊 AUDIO DE EXPLOSIÓN
   =========================== */
const explosionSound = new Audio("Explosion.mp3");
explosionSound.volume = 1.0;
explosionSound.addEventListener("canplaythrough", () => {
    explosionSound.loaded = true;
});
function playExplosion() {
    if (!explosionSound.loaded) return;
    const s = explosionSound.cloneNode();
    s.volume = 1.0;
    s.play().catch(() => {});
}

/* VARIABLES DEL JUEGO */
let nave;
let naveBox = new THREE.Box3();
let targetY = 3;
let targetX = 0;
let score = 0;
let bestScore = 0;
let difficultySpeed = 0;
let cameraShakeIntensity = 0;
let respawnStarsNow = false;
let meteoritosActive = false;
let gamePaused = false;
let startTime = Date.now();

const loaderFbx = new FBXLoader();
const textureLoader = new THREE.TextureLoader();

/* FUENTE */
const arcadeFont = document.createElement("style");
arcadeFont.innerHTML = `
@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');
`;
document.head.appendChild(arcadeFont);

/* HUD */
const hud = document.createElement("div");
hud.style.position = "fixed";
hud.style.top = "10px";
hud.style.left = "10px";
hud.style.color = "#00FFEA";
hud.style.fontFamily = "Press Start 2P, monospace";
hud.style.fontSize = "22px";
hud.style.letterSpacing = "2px";
hud.style.textShadow = "0 0 8px #00FFF6";
hud.style.zIndex = "9999";
hud.style.pointerEvents = "none";
hud.innerHTML = `Score: 0<br>Best: ${localStorage.getItem("bestScore") || 0}`;
document.body.appendChild(hud);

/* BIENVENIDA */
const welcomeMsg = document.createElement("div");
welcomeMsg.style.position = "fixed";
welcomeMsg.style.top = "50%";
welcomeMsg.style.left = "50%";
welcomeMsg.style.transform = "translate(-50%, -50%)";
welcomeMsg.style.color = "#FFFF00";
welcomeMsg.style.fontFamily = "Press Start 2P, monospace";
welcomeMsg.style.fontSize = "50px";
welcomeMsg.style.textShadow = "0 0 15px #FFFF00, 0 0 30px #FFFF00";
welcomeMsg.style.letterSpacing = "4px";
welcomeMsg.style.zIndex = "9999";
welcomeMsg.innerHTML = "BIENVENIDO";
document.body.appendChild(welcomeMsg);

/* GAME OVER */
const gameOverMsg = document.createElement("div");
gameOverMsg.style.position = "fixed";
gameOverMsg.style.top = "50%";
gameOverMsg.style.left = "50%";
gameOverMsg.style.transform = "translate(-50%, -50%)";
gameOverMsg.style.color = "#FF0055";
gameOverMsg.style.fontFamily = "Press Start 2P, monospace";
gameOverMsg.style.fontSize = "50px";
gameOverMsg.style.textShadow = "0 0 15px #FF0055, 0 0 30px #FF0055";
gameOverMsg.style.letterSpacing = "4px";
gameOverMsg.style.display = "none";
gameOverMsg.style.zIndex = "9999";
gameOverMsg.innerHTML = "GAME OVER";
document.body.appendChild(gameOverMsg);

/* ESTRELLAS */
const stars = [];
const meteorTexture = textureLoader.load("meteoro.jpg");
function addStar() {
    const geo = new THREE.SphereGeometry(1.2, 10, 10);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    const star = new THREE.Mesh(geo, mat);
    const [x, y, z] = Array(3).fill().map(() => THREE.MathUtils.randFloatSpread(900));
    star.position.set(x, y, z);
    star.userData.twinkleSpeed = THREE.MathUtils.randFloat(0.001, 0.008);
    scene.add(star);
    stars.push(star);
}
Array(900).fill().forEach(addStar);

/* NAVE */
const texturaNave = textureLoader.load("superttt.png");
loaderFbx.load("nave.fbx", (object) => {
    object.scale.set(0.07, 0.07, -0.07);
    object.position.set(0, 3, 30);
    object.rotation.set(Math.PI / 10, Math.PI, 0);
    object.traverse((child) => {
        if (child.isMesh) {
            child.material = new THREE.MeshStandardMaterial({
                map: texturaNave,
                roughness: 0.8,
                metalness: 0.2
            });
        }
    });
    nave = object;
    scene.add(object);
});

/* METEORITOS */
const obstacles = [];
function resetObstacle(obj) {
    if (!nave) return;
    obj.position.set(
        nave.position.x + THREE.MathUtils.randFloat(-120, 120),
        nave.position.y + THREE.MathUtils.randFloat(-90, 90),
        nave.position.z - THREE.MathUtils.randFloat(180, 350)
    );
    obj.userData.velocity = new THREE.Vector3(
        THREE.MathUtils.randFloat(-0.35, 0.35),
        THREE.MathUtils.randFloat(-0.35, 0.35),
        THREE.MathUtils.randFloat(0.8, 1.5) + difficultySpeed
    );
}
function addObstacle(path) {
    loaderFbx.load(path, (obj) => {
        obj.scale.set(0.07, 0.07, 0.07);
        obj.userData.box = new THREE.Box3();
        obj.traverse((child) => {
            if (child.isMesh) {
                child.material = new THREE.MeshStandardMaterial({
                    map: meteorTexture,
                    roughness: 0.9,
                    metalness: 0.1
                });
            }
        });
        resetObstacle(obj);
        scene.add(obj);
        obstacles.push(obj);
    });
}
for (let i = 0; i < 6; i++) addObstacle("meteorito.fbx");

/* LUZ */
scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(50, 50, 50);
scene.add(dirLight);

/* CÁMARA */
camera.position.set(0, 0, 220);

/* MOVIMIENTO */
window.addEventListener("mousemove", (e) => {
    if (gamePaused) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    targetX = THREE.MathUtils.lerp(-60, 60, nx);
    targetY = THREE.MathUtils.lerp(-50, 50, -ny);
});

/* GAME OVER */
function triggerGameOver() {
    gamePaused = true;
    gameOverMsg.style.display = "block";
    cameraShakeIntensity = 8;
    crearExplosion(nave.position);
    playExplosion();
    setTimeout(() => { location.reload(); }, 2000);
}

/* PUNTOS ANIMADOS */
function spawnFloatingPoints(amount, x, y) {
    const pointDiv = document.createElement("div");
    pointDiv.style.position = "fixed";
    pointDiv.style.left = `${x}px`;
    pointDiv.style.top = `${y}px`;
    pointDiv.style.color = "#00FFEA";
    pointDiv.style.fontFamily = "Press Start 2P, monospace";
    pointDiv.style.fontSize = "20px";
    pointDiv.style.textShadow = "0 0 8px #00FFF6";
    pointDiv.style.pointerEvents = "none";
    pointDiv.innerHTML = `+${amount}`;
    document.body.appendChild(pointDiv);
    let opacity = 1;
    let offsetY = 0;
    const floatAnim = setInterval(() => {
        offsetY -= 1.2;
        opacity -= 0.03;
        pointDiv.style.top = `${y + offsetY}px`;
        pointDiv.style.opacity = opacity;
        if (opacity <= 0) {
            clearInterval(floatAnim);
            pointDiv.remove();
        }
    }, 16);
}

/* ACTIVAR METEORITOS DESPUÉS DE BIENVENIDA */
setTimeout(() => {
    welcomeMsg.style.display = "none";
    meteoritosActive = true;
    startTime = Date.now();
    gamePaused = false;
}, 2000);

/* ⭐ EXPLOSIONES VISUALES ⭐ */
const explosiones = [];
function crearExplosion(pos) {
    const cantidad = 200;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(cantidad * 3);
    const velocities = [];
    for (let i = 0; i < cantidad; i++) {
        positions[i * 3] = pos.x;
        positions[i * 3 + 1] = pos.y;
        positions[i * 3 + 2] = pos.z;
        const speed = 1 + Math.random() * 3;
        velocities.push(
            (Math.random() - 0.5) * speed,
            (Math.random() - 0.5) * speed,
            (Math.random() - 0.5) * speed
        );
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
        color: 0xff2200,
        size: 80,
        blending: THREE.AdditiveBlending,
        transparent: true
    });
    const pts = new THREE.Points(geometry, material);
    pts.userData.vel = velocities;
    pts.userData.life = 1.5;
    scene.add(pts);
    explosiones.push(pts);
}

/* LOOP PRINCIPAL */
function animate() {
    if (gamePaused) return;
    respawnStarsNow = false;
    const currentTime = Date.now();
    const elapsed = (currentTime - startTime) / 1000;
    if (nave) {
        nave.position.x += (targetX - nave.position.x) * 0.06;
        nave.position.y += (targetY - nave.position.y) * 0.06;
        naveBox.setFromObject(nave);
    }
    if (meteoritosActive) {
        let velocityIncrement = 0.00035;
        if (elapsed > 15) velocityIncrement += 0.002;
        obstacles.forEach(o => o.userData.velocity.z += velocityIncrement);
        difficultySpeed += velocityIncrement;
    }
    stars.forEach(star => {
        star.position.z += 1.35;
        star.material.opacity = Math.abs(Math.sin(Date.now() * star.userData.twinkleSpeed)) * 0.8 + 0.2;
        const scale = THREE.MathUtils.clamp((700 - star.position.z) / 700, 0.5, 6.0);
        star.scale.set(scale, scale, scale);
        if (star.position.z > 350) {
            star.position.z = -1500;
            star.scale.set(0.5, 0.5, 0.5);
            respawnStarsNow = true;
        }
    });
    if (meteoritosActive) {
        obstacles.forEach(obs => {
            obs.rotation.x += 0.02;
            obs.rotation.y += 0.015;
            obs.position.add(obs.userData.velocity);
            obs.userData.box.setFromObject(obs);
            const reducedBox = obs.userData.box.clone();
            const factor = 0.55;
            const v = new THREE.Vector3();
            reducedBox.getSize(v);
            const shrink = v.multiplyScalar((1 - factor) / 2);
            reducedBox.min.add(shrink);
            reducedBox.max.sub(shrink);
            if (reducedBox.intersectsBox(naveBox)) {
                crearExplosion(nave.position);
                playExplosion();
                const storedBest = parseInt(localStorage.getItem("bestScore")) || 0;
                if (score > storedBest) localStorage.setItem("bestScore", Math.floor(score));
                score = 0;
                hud.innerHTML = `Score: 0<br>Best: ${storedBest}`;
                obstacles.forEach(resetObstacle);
                triggerGameOver();
            }
            if (respawnStarsNow && obs.position.z > nave.position.z + 120) {
                score += 10;
                hud.innerHTML = `Score: ${Math.floor(score)}<br>Best: ${Math.max(score, bestScore)}`;
                resetObstacle(obs);
                spawnFloatingPoints(10, window.innerWidth / 2, window.innerHeight / 2);
            }
        });
    }
    explosiones.forEach((expl, index) => {
        const positions = expl.geometry.attributes.position.array;
        for (let i = 0; i < positions.length; i += 3) {
            positions[i] += expl.userData.vel[i];
            positions[i + 1] += expl.userData.vel[i + 1];
            positions[i + 2] += expl.userData.vel[i + 2];
            expl.userData.vel[i + 1] -= 0.05;
        }
        expl.userData.life -= 0.02;
        expl.material.opacity = expl.userData.life;
        expl.geometry.attributes.position.needsUpdate = true;
        if (expl.userData.life <= 0) {
            scene.remove(expl);
            explosiones.splice(index, 1);
        }
    });
    if (cameraShakeIntensity > 0) {
        camera.position.x += (Math.random() - 0.5) * cameraShakeIntensity;
        camera.position.y += (Math.random() - 0.5) * cameraShakeIntensity;
        cameraShakeIntensity *= 0.90;
    } else {
        camera.position.lerp(new THREE.Vector3(0, 0, 220), 0.05);
    }
    renderer.render(scene, camera);
}

/* RESPONSIVE */
window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});