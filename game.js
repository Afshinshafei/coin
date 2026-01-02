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
        console.log('Start button:', startBtn);
        console.log('AR Scene:', arScene);
        
        // Check if elements exist
        if (!startBtn) {
            console.error('Start button not found!');
            return;
        }
        
        if (!arScene) {
            console.error('AR scene not found!');
            return;
        }
        
        // Add multiple event listeners to ensure click works
        startBtn.addEventListener('click', function(e) {
            console.log('Button clicked via addEventListener');
            e.preventDefault();
            e.stopPropagation();
            startAR();
        });
        
        startBtn.addEventListener('touchend', function(e) {
            console.log('Button touched via touchend');
            e.preventDefault();
            e.stopPropagation();
            startAR();
        });
        
        // Also try onclick as fallback
        startBtn.onclick = function(e) {
            console.log('Button clicked via onclick');
            e.preventDefault();
            e.stopPropagation();
            startAR();
        };
        
        // Listen for AR session events
        if (arScene) {
            arScene.addEventListener('enter-vr', onEnterAR);
            arScene.addEventListener('exit-vr', onExitAR);
            arScene.addEventListener('ar-hit-test-select', onHitTestSelect);
        }
        
        console.log('Coin Hunter AR initialized');
    }

    // Start AR Session
    async function startAR() {
        console.log('=== START AR CALLED ===');
        console.log('Navigator XR:', navigator.xr);
        console.log('User Agent:', navigator.userAgent);
        
        // Show immediate feedback
        showMessage('Starting AR...', 2000);
        startBtn.disabled = true;
        startBtn.textContent = 'LOADING...';
        
        // Check for WebXR support
        if (!navigator.xr) {
            console.error('WebXR not available in navigator.xr');
            showMessage('WebXR not supported. iOS Safari requires iOS 13+ with ARKit.');
            startBtn.disabled = false;
            startBtn.textContent = 'START AR';
            return;
        }

        try {
            console.log('Checking AR support...');
            // Check if AR is supported
            let supported = false;
            try {
                supported = await navigator.xr.isSessionSupported('immersive-ar');
                console.log('AR supported check result:', supported);
            } catch (checkError) {
                console.error('Error checking AR support:', checkError);
                // On iOS, sometimes we need to try anyway
                if (navigator.userAgent.match(/iPhone|iPad|iPod/i)) {
                    console.log('iOS detected, attempting AR anyway');
                    supported = true; // Try anyway on iOS
                } else {
                    throw checkError;
                }
            }
            
            if (!supported) {
                showMessage('AR not supported. Use Safari on iOS 13+ or Chrome on Android.');
                console.error('AR not supported');
                startBtn.disabled = false;
                startBtn.textContent = 'START AR';
                return;
            }

            console.log('AR is supported, proceeding...');

            // Hide start screen and show AR scene
            if (startScreen) startScreen.classList.add('hidden');
            if (arScene) arScene.classList.remove('hidden');
            if (gameUI) gameUI.classList.remove('hidden');

            console.log('Scene visibility updated');

            // Wait for scene to be ready, then enter VR
            const tryEnterAR = () => {
                console.log('Attempting to enter AR mode');
                enterARMode();
            };

            if (arScene.hasLoaded) {
                console.log('Scene already loaded');
                setTimeout(tryEnterAR, 500);
            } else {
                console.log('Waiting for scene to load...');
                arScene.addEventListener('loaded', () => {
                    console.log('Scene loaded event fired');
                    setTimeout(tryEnterAR, 500);
                }, { once: true });
                
                // Fallback timeout
                setTimeout(() => {
                    console.log('Scene load timeout, trying anyway');
                    tryEnterAR();
                }, 3000);
            }
            
        } catch (e) {
            console.error('Error starting AR:', e);
            console.error('Error stack:', e.stack);
            showMessage('Error: ' + (e.message || 'Unknown error. Check console.'));
            if (startScreen) startScreen.classList.remove('hidden');
            if (arScene) arScene.classList.add('hidden');
            if (gameUI) gameUI.classList.add('hidden');
            startBtn.disabled = false;
            startBtn.textContent = 'START AR';
        }
    }
    
    // Expose startAR globally for HTML onclick fallback
    window.gameStartAR = startAR;

    // Enter AR mode
    function enterARMode() {
        console.log('=== ENTER AR MODE ===');
        console.log('AR Scene element:', arScene);
        console.log('AR Scene methods:', Object.getOwnPropertyNames(arScene));
        
        // Multiple attempts to start AR
        const attempts = [
            () => {
                console.log('Attempt 1: Looking for VR button');
                const enterVRButton = document.querySelector('.a-enter-vr-button');
                if (enterVRButton) {
                    console.log('Found VR button, clicking it');
                    enterVRButton.style.display = 'block';
                    enterVRButton.click();
                    return true;
                }
                return false;
            },
            () => {
                console.log('Attempt 2: Calling enterVR method');
                if (arScene && typeof arScene.enterVR === 'function') {
                    console.log('Calling enterVR()');
                    arScene.enterVR();
                    return true;
                }
                return false;
            },
            () => {
                console.log('Attempt 3: Calling enterAR method');
                if (arScene && typeof arScene.enterAR === 'function') {
                    console.log('Calling enterAR()');
                    arScene.enterAR();
                    return true;
                }
                return false;
            },
            () => {
                console.log('Attempt 4: Using XR session directly');
                if (navigator.xr && arScene.renderer && arScene.renderer.xr) {
                    navigator.xr.requestSession('immersive-ar', {
                        requiredFeatures: ['hit-test', 'local-floor'],
                        optionalFeatures: ['dom-overlay'],
                        domOverlay: { root: document.getElementById('game-ui') }
                    }).then((session) => {
                        console.log('XR session created:', session);
                        arScene.renderer.xr.setSession(session);
                    }).catch((err) => {
                        console.error('Error creating XR session:', err);
                        showMessage('Failed to start AR session: ' + err.message);
                    });
                    return true;
                }
                return false;
            }
        ];
        
        let attemptIndex = 0;
        const tryNext = () => {
            if (attemptIndex < attempts.length) {
                const success = attempts[attemptIndex]();
                attemptIndex++;
                if (!success && attemptIndex < attempts.length) {
                    setTimeout(tryNext, 500);
                } else if (!success) {
                    console.error('All AR start attempts failed');
                    showMessage('Failed to start AR. Check browser console for details.');
                    startBtn.disabled = false;
                    startBtn.textContent = 'START AR';
                }
            }
        };
        
        // Start first attempt after a short delay
        setTimeout(tryNext, 200);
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

    // Global function for HTML onclick fallback - will be set after startAR is defined
    window.startARTest = function() {
        console.log('=== HTML ONCLICK FIRED ===');
        const btn = document.getElementById('start-btn');
        if (btn) {
            btn.style.background = 'red';
            setTimeout(() => {
                btn.style.background = '';
            }, 500);
        }
        // Call the actual startAR function
        if (window.gameStartAR && typeof window.gameStartAR === 'function') {
            window.gameStartAR();
        } else {
            console.error('startAR function not found! Trying to trigger click event instead.');
            // Trigger a click event as fallback
            if (btn) {
                btn.dispatchEvent(new Event('click', { bubbles: true }));
            }
        }
    };

    // Initialize when DOM is ready
    function doInit() {
        console.log('=== DO INIT CALLED ===');
        console.log('Document ready state:', document.readyState);
        console.log('Start button exists:', !!document.getElementById('start-btn'));
        console.log('AR scene exists:', !!document.getElementById('ar-scene'));
        
        // Show initialization message
        const msgEl = document.getElementById('message');
        if (msgEl) {
            msgEl.textContent = 'Initializing...';
            msgEl.classList.add('show');
            setTimeout(() => {
                msgEl.classList.remove('show');
            }, 2000);
        }
        
        try {
            init();
            console.log('✓ Initialization complete');
        } catch (error) {
            console.error('Error in init:', error);
            if (msgEl) {
                msgEl.textContent = 'Initialization error: ' + error.message;
                msgEl.classList.add('show');
            }
        }
    }
    
    // Global test function
    window.testARButton = function() {
        console.log('=== TESTING AR BUTTON ===');
        const btn = document.getElementById('start-btn');
        if (!btn) {
            console.error('Button not found!');
            return false;
        }
        console.log('Button found:', btn);
        console.log('Button onclick:', btn.onclick);
        console.log('Button event listeners:', getEventListeners ? getEventListeners(btn) : 'N/A');
        
        // Try to click it programmatically
        btn.click();
        return true;
    };

    if (document.readyState === 'loading') {
        console.log('Document still loading, waiting for DOMContentLoaded');
        document.addEventListener('DOMContentLoaded', doInit);
    } else {
        console.log('Document already ready, initializing immediately');
        // Small delay to ensure all scripts are loaded
        setTimeout(doInit, 100);
    }
    
    // Also try after window load
    window.addEventListener('load', () => {
        console.log('Window loaded event fired');
        if (!state || state.score === undefined) {
            console.log('State not initialized, trying init again');
            doInit();
        }
    });

})();
