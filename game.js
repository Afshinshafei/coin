// Coin Hunter AR - Game Logic

// Wait for A-Frame to be ready
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded');
    
    // Wait for A-Frame
    if (typeof AFRAME === 'undefined') {
        window.addEventListener('load', initGame);
    } else {
        initGame();
    }
});

function initGame() {
    console.log('=== INITIALIZING GAME ===');
    
    // Check if A-Frame is loaded
    if (typeof AFRAME === 'undefined') {
        console.error('A-Frame not loaded!');
        alert('A-Frame library failed to load. Please refresh the page.');
        return;
    }
    
    console.log('A-Frame version:', AFRAME.version);
    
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

    // Verify elements exist
    if (!startBtn) {
        console.error('Start button not found!');
        return;
    }
    if (!arScene) {
        console.error('AR scene not found!');
        return;
    }

    console.log('All elements found');

    // Simple button test - make it work first
    function testButton() {
        console.log('BUTTON CLICKED!');
        alert('Button works! Starting AR...');
        startAR();
    }

    // Add event listeners
    startBtn.addEventListener('click', testButton);
    startBtn.addEventListener('touchend', function(e) {
        e.preventDefault();
        testButton();
    });
    
    // Also set onclick directly
    startBtn.onclick = testButton;
    
    // Expose globally for HTML onclick
    window.startARTest = testButton;
    window.gameStartAR = startAR;

    // Listen for AR session events
    arScene.addEventListener('enter-vr', onEnterAR);
    arScene.addEventListener('exit-vr', onExitAR);
    
    console.log('Event listeners attached');

    // Start AR Session
    async function startAR() {
        console.log('=== START AR FUNCTION CALLED ===');
        
        // Immediate visual feedback
        if (startBtn) {
            startBtn.disabled = true;
            startBtn.textContent = 'LOADING...';
            startBtn.style.background = '#888';
        }
        
        showMessage('Starting AR...', 2000);
        
        // Check for WebXR
        console.log('Checking WebXR support...');
        console.log('navigator.xr:', navigator.xr);
        console.log('User Agent:', navigator.userAgent);
        
        if (!navigator.xr) {
            const errorMsg = 'WebXR not available. iOS Safari requires iOS 15+ with ARKit support.';
            console.error(errorMsg);
            showMessage(errorMsg, 5000);
            resetButton();
            return;
        }

        try {
            // Check AR support
            let supported = false;
            try {
                supported = await navigator.xr.isSessionSupported('immersive-ar');
                console.log('AR supported:', supported);
            } catch (e) {
                console.error('Error checking AR support:', e);
                // On iOS, try anyway
                if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
                    console.log('iOS detected, will try AR anyway');
                    supported = true;
                } else {
                    throw e;
                }
            }

            if (!supported) {
                showMessage('AR not supported on this device/browser.', 5000);
                resetButton();
                return;
            }

            // Hide start screen, show scene
            console.log('Showing AR scene...');
            if (startScreen) startScreen.classList.add('hidden');
            if (arScene) {
                arScene.classList.remove('hidden');
                // Wait a moment for scene to render
                setTimeout(() => {
                    enterARMode();
                }, 500);
            }
            
        } catch (e) {
            console.error('Error in startAR:', e);
            showMessage('Error: ' + (e.message || 'Unknown error'), 5000);
            resetButton();
        }
    }

    function resetButton() {
        if (startBtn) {
            startBtn.disabled = false;
            startBtn.textContent = 'START AR';
            startBtn.style.background = '';
        }
    }

    // Enter AR mode
    function enterARMode() {
        console.log('=== ENTER AR MODE ===');
        
        // Method 1: Try A-Frame's enterVR
        if (arScene && typeof arScene.enterVR === 'function') {
            console.log('Trying enterVR()...');
            try {
                arScene.enterVR();
                return;
            } catch (e) {
                console.error('enterVR failed:', e);
            }
        }
        
        // Method 2: Look for VR button and click it
        setTimeout(() => {
            const vrButton = document.querySelector('.a-enter-vr-button');
            if (vrButton) {
                console.log('Found VR button, clicking...');
                vrButton.style.display = 'block';
                vrButton.style.visibility = 'visible';
                vrButton.click();
                return;
            }
            
            // Method 3: Direct XR session
            console.log('Trying direct XR session...');
            if (navigator.xr && arScene.renderer) {
                navigator.xr.requestSession('immersive-ar', {
                    requiredFeatures: ['local-floor'],
                    optionalFeatures: ['hit-test', 'dom-overlay']
                }).then(session => {
                    console.log('XR session created');
                    if (arScene.renderer && arScene.renderer.xr) {
                        arScene.renderer.xr.setSession(session);
                    }
                }).catch(err => {
                    console.error('Failed to create XR session:', err);
                    showMessage('Failed to start AR: ' + err.message, 5000);
                    resetButton();
                });
            } else {
                console.error('Cannot create XR session - renderer not ready');
                showMessage('AR scene not ready. Please refresh.', 5000);
                resetButton();
            }
        }, 1000);
    }

    // AR Session Started
    function onEnterAR() {
        console.log('=== AR SESSION ENTERED ===');
        state.isARActive = true;
        showMessage('AR Active! Point at ground to place coins.', 3000);
        requestAnimationFrame(gameLoop);
    }

    // AR Session Ended
    function onExitAR() {
        console.log('AR session exited');
        state.isARActive = false;
        if (startScreen) startScreen.classList.remove('hidden');
        if (arScene) arScene.classList.add('hidden');
        if (gameUI) gameUI.classList.add('hidden');
    }

    // Spawn a coin at position
    function spawnCoinAt(x, y, z) {
        if (state.coins.length >= state.maxCoins) return;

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

    // Auto spawn coins
    function autoSpawnCoins() {
        if (state.coins.length >= state.maxCoins || !camera || !camera.object3D) return;
        
        const cameraWorldPos = new THREE.Vector3();
        camera.object3D.getWorldPosition(cameraWorldPos);
        
        const angle = Math.random() * Math.PI * 2;
        const distance = 1 + Math.random() * 2;
        const x = cameraWorldPos.x + Math.cos(angle) * distance;
        const z = cameraWorldPos.z + Math.sin(angle) * distance;
        const y = 0.3 + Math.random() * 0.5;
        
        spawnCoinAt(x, y, z);
    }

    // Check coin collection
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
        state.coins.splice(index, 1);
        state.score++;
        updateScoreDisplay();
        
        coinEntity.setAttribute('animation__collect', {
            property: 'scale',
            to: '0 0 0',
            dur: 200,
            easing: 'easeInBack'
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

    // Update score
    function updateScoreDisplay() {
        if (scoreDisplay) {
            scoreDisplay.textContent = state.score;
            scoreDisplay.style.transform = 'scale(1.3)';
            setTimeout(() => {
                scoreDisplay.style.transform = 'scale(1)';
            }, 150);
        }
    }

    // Show message
    function showMessage(text, duration = 3000) {
        console.log('Message:', text);
        if (messageEl) {
            messageEl.textContent = text;
            messageEl.classList.add('show');
            setTimeout(() => {
                messageEl.classList.remove('show');
            }, duration);
        }
    }

    // Game loop
    function gameLoop(timestamp) {
        if (!state.isARActive) return;
        
        checkCoinCollection();
        
        if (timestamp - state.lastSpawnTime > state.spawnInterval) {
            autoSpawnCoins();
            state.lastSpawnTime = timestamp;
        }
        
        requestAnimationFrame(gameLoop);
    }

    console.log('Game initialized successfully');
}
