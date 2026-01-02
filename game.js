// Coin Hunter AR - Game Logic

// Register A-Frame component for AR hit testing
AFRAME.registerComponent('ar-hit-test', {
    init: function () {
        this.xrHitTestSource = null;
        this.viewerSpace = null;
        this.refSpace = null;

        this.el.sceneEl.renderer.xr.addEventListener('sessionstart', () => {
            console.log('XR Session started');
            const session = this.el.sceneEl.renderer.xr.getSession();
            
            if (session) {
                session.addEventListener('selectstart', (event) => {
                    console.log('Select start event');
                    this.onSelect(event);
                });

                session.requestReferenceSpace('viewer').then((space) => {
                    this.viewerSpace = space;
                    session.requestHitTestSource({ space: this.viewerSpace }).then((hitTestSource) => {
                        this.xrHitTestSource = hitTestSource;
                        console.log('Hit test source created');
                    }).catch((err) => {
                        console.error('Error creating hit test source:', err);
                    });
                });

                session.requestReferenceSpace('local-floor').then((space) => {
                    this.refSpace = space;
                });
            }
        });

        this.el.sceneEl.renderer.xr.addEventListener('sessionend', () => {
            console.log('XR Session ended');
            this.xrHitTestSource = null;
            this.viewerSpace = null;
            this.refSpace = null;
        });
    },

    tick: function () {
        if (this.xrHitTestSource && this.refSpace) {
            const frame = this.el.sceneEl.frame;
            if (frame) {
                const hitTestResults = frame.getHitTestResults(this.xrHitTestSource);
                if (hitTestResults.length > 0) {
                    const hit = hitTestResults[0];
                    const pose = hit.getPose(this.refSpace);
                    
                    if (pose) {
                        const reticle = document.getElementById('reticle');
                        if (reticle) {
                            reticle.object3D.visible = true;
                            reticle.object3D.position.set(
                                pose.transform.position.x,
                                pose.transform.position.y,
                                pose.transform.position.z
                            );
                            reticle.object3D.quaternion.set(
                                pose.transform.orientation.x,
                                pose.transform.orientation.y,
                                pose.transform.orientation.z,
                                pose.transform.orientation.w
                            );
                        }
                        
                        // Store last hit position for spawning
                        this.el.sceneEl.lastHitPosition = pose.transform.position;
                    }
                }
            }
        }
    },

    onSelect: function(event) {
        if (this.el.sceneEl.lastHitPosition) {
            const pos = this.el.sceneEl.lastHitPosition;
            this.el.emit('ar-hit-test-select', {
                position: { x: pos.x, y: pos.y, z: pos.z }
            });
            console.log('Hit test select at:', pos);
        }
    }
});

(function() {
    'use strict';

    // Game State
    const state = {
        score: 0,
        coins: [],
        isARActive: false,
        lastSpawnTime: 0,
        spawnInterval: 3000,
        maxCoins: 5,
        collectionDistance: 0.5,
        coinFloatHeight: 0.3
    };

    // DOM Elements
    const startScreen = document.getElementById('start-screen');
    const startBtn = document.getElementById('start-btn');
    const gameUI = document.getElementById('game-ui');
    const scoreDisplay = document.getElementById('score');
    const messageEl = document.getElementById('message');
    const arScene = document.getElementById('ar-scene');
    const coinsContainer = document.getElementById('coins-container');
    const reticle = document.getElementById('reticle');
    const camera = document.getElementById('camera');

    // Initialize
    function init() {
        console.log('Initializing Coin Hunter AR');
        
        startBtn.addEventListener('click', startAR);
        
        // Listen for AR session events
        arScene.addEventListener('enter-vr', onEnterAR);
        arScene.addEventListener('exit-vr', onExitAR);
        
        // Set up hit test handling
        arScene.addEventListener('ar-hit-test-select', onHitTestSelect);
        
        console.log('Coin Hunter AR initialized');
    }

    // Start AR Session
    async function startAR() {
        console.log('Start AR button clicked');
        
        // Check for WebXR support
        if (!navigator.xr) {
            showMessage('WebXR not supported. Please use an AR-capable device with Chrome or Safari.');
            console.error('WebXR not available');
            return;
        }

        try {
            // Check if AR is supported
            const supported = await navigator.xr.isSessionSupported('immersive-ar');
            console.log('AR supported:', supported);
            
            if (!supported) {
                showMessage('AR not supported on this device. Try Chrome on Android or Safari on iOS.');
                console.error('AR not supported');
                return;
            }

            // Hide start screen and show AR scene
            startScreen.classList.add('hidden');
            arScene.classList.remove('hidden');
            gameUI.classList.remove('hidden');

            // Wait for scene to be ready, then enter VR
            if (arScene.hasLoaded) {
                enterARMode();
            } else {
                arScene.addEventListener('loaded', enterARMode, { once: true });
            }
            
        } catch (e) {
            console.error('Error starting AR:', e);
            showMessage('Error starting AR: ' + e.message);
            startScreen.classList.remove('hidden');
            arScene.classList.add('hidden');
            gameUI.classList.add('hidden');
        }
    }

    // Enter AR mode
    function enterARMode() {
        console.log('Scene loaded, entering AR mode');
        
        setTimeout(() => {
            // Try to trigger AR session
            const enterVRButton = document.querySelector('.a-enter-vr-button');
            if (enterVRButton) {
                console.log('Found VR button, clicking it');
                enterVRButton.click();
            } else {
                console.log('Calling enterVR method directly');
                if (arScene.enterVR) {
                    arScene.enterVR();
                } else {
                    console.error('enterVR method not found');
                    showMessage('Failed to start AR. Please refresh the page.');
                }
            }
        }, 100);
    }

    // AR Session Started
    function onEnterAR() {
        console.log('AR session entered');
        state.isARActive = true;
        showMessage('Point at the ground to place coins!');
        
        // Start the game loop
        requestAnimationFrame(gameLoop);
        
        // Spawn initial coins after a short delay
        setTimeout(() => {
            showMessage('Walk through coins to collect them!');
        }, 3000);
    }

    // AR Session Ended
    function onExitAR() {
        console.log('AR session exited');
        state.isARActive = false;
        startScreen.classList.remove('hidden');
        arScene.classList.add('hidden');
        gameUI.classList.add('hidden');
    }

    // Handle hit test select (user tapped on surface)
    function onHitTestSelect(event) {
        console.log('Hit test select event:', event.detail);
        if (event.detail && event.detail.position) {
            const pos = event.detail.position;
            spawnCoinAt(pos.x, pos.y + state.coinFloatHeight, pos.z);
        }
    }

    // Spawn a coin at position
    function spawnCoinAt(x, y, z) {
        if (state.coins.length >= state.maxCoins) {
            console.log('Max coins reached');
            return;
        }

        console.log(`Spawning coin at ${x}, ${y}, ${z}`);

        const coinEntity = document.createElement('a-entity');
        coinEntity.setAttribute('gltf-model', '#coin-model');
        coinEntity.setAttribute('position', `${x} ${y} ${z}`);
        coinEntity.setAttribute('scale', '0.3 0.3 0.3');
        coinEntity.setAttribute('animation', {
            property: 'rotation',
            to: '0 360 0',
            loop: true,
            dur: 2000,
            easing: 'linear'
        });
        coinEntity.setAttribute('animation__float', {
            property: 'position',
            to: `${x} ${y + 0.1} ${z}`,
            dir: 'alternate',
            loop: true,
            dur: 1000,
            easing: 'easeInOutSine'
        });

        coinEntity.classList.add('coin');
        coinEntity.dataset.baseY = y;
        
        coinsContainer.appendChild(coinEntity);
        state.coins.push(coinEntity);
        
        // Spawn animation
        coinEntity.setAttribute('scale', '0 0 0');
        coinEntity.setAttribute('animation__spawn', {
            property: 'scale',
            from: '0 0 0',
            to: '0.3 0.3 0.3',
            dur: 300,
            easing: 'easeOutBack'
        });
    }

    // Spawn coins automatically at random positions around user
    function autoSpawnCoins() {
        if (state.coins.length >= state.maxCoins) return;
        
        if (!camera || !camera.object3D) {
            console.log('Camera not ready');
            return;
        }
        
        const cameraWorldPos = new THREE.Vector3();
        camera.object3D.getWorldPosition(cameraWorldPos);
        
        // Random position 1-3 meters away from camera
        const angle = Math.random() * Math.PI * 2;
        const distance = 1 + Math.random() * 2;
        
        const x = cameraWorldPos.x + Math.cos(angle) * distance;
        const z = cameraWorldPos.z + Math.sin(angle) * distance;
        const y = 0.3 + Math.random() * 0.5;
        
        spawnCoinAt(x, y, z);
    }

    // Check if user collected any coins
    function checkCoinCollection() {
        if (!camera || !camera.object3D) return;
        
        const cameraWorldPos = new THREE.Vector3();
        camera.object3D.getWorldPosition(cameraWorldPos);
        
        for (let i = state.coins.length - 1; i >= 0; i--) {
            const coin = state.coins[i];
            if (!coin || !coin.object3D) continue;
            
            const coinWorldPos = new THREE.Vector3();
            coin.object3D.getWorldPosition(coinWorldPos);
            
            const distance = cameraWorldPos.distanceTo(coinWorldPos);
            
            if (distance < state.collectionDistance) {
                collectCoin(coin, i);
            }
        }
    }

    // Collect a coin
    function collectCoin(coinEntity, index) {
        console.log('Coin collected!');
        
        state.coins.splice(index, 1);
        state.score++;
        updateScoreDisplay();
        
        // Collection animation
        coinEntity.setAttribute('animation__collect', {
            property: 'scale',
            to: '0 0 0',
            dur: 200,
            easing: 'easeInBack'
        });
        
        coinEntity.setAttribute('animation__fly', {
            property: 'position',
            to: `${coinEntity.object3D.position.x} ${coinEntity.object3D.position.y + 1} ${coinEntity.object3D.position.z}`,
            dur: 200,
            easing: 'easeOut'
        });
        
        setTimeout(() => {
            if (coinEntity.parentNode) {
                coinEntity.parentNode.removeChild(coinEntity);
            }
        }, 250);
        
        if (state.score % 5 === 0) {
            showMessage(`Awesome! ${state.score} coins collected!`);
        }
    }

    // Update score display
    function updateScoreDisplay() {
        scoreDisplay.textContent = state.score;
        scoreDisplay.style.transform = 'scale(1.3)';
        setTimeout(() => {
            scoreDisplay.style.transform = 'scale(1)';
        }, 150);
    }

    // Show message
    function showMessage(text, duration = 3000) {
        console.log('Message:', text);
        messageEl.textContent = text;
        messageEl.classList.add('show');
        
        setTimeout(() => {
            messageEl.classList.remove('show');
        }, duration);
    }

    // Main game loop
    function gameLoop(timestamp) {
        if (!state.isARActive) return;
        
        checkCoinCollection();
        
        if (timestamp - state.lastSpawnTime > state.spawnInterval) {
            autoSpawnCoins();
            state.lastSpawnTime = timestamp;
        }
        
        requestAnimationFrame(gameLoop);
    }

    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
