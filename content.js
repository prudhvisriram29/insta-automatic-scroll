(function() {
  'use strict';

  let isActive = false;
  let videoElement = null;
  let canvasElement = null;
  let gestureUI = null;
  let hands = null;
  let camera = null;
  let lastSwipeY = null;
  let lastSwipeTime = 0;
  let heartGestureFrames = 0;
  let lastLikeTime = 0;

  // Check if we're on Instagram
  function isInstagramReels() {
    return window.location.href.includes('instagram.com/reels') || 
           window.location.href.includes('instagram.com/reel/');
  }

  // Auto-redirect to reels if on homepage
  if (window.location.href === 'https://www.instagram.com/' || 
      window.location.href === 'https://www.instagram.com') {
    console.log('Redirecting to Instagram Reels...');
    window.location.href = 'https://www.instagram.com/reels/';
  }

  // Initialize when on reels page
  if (isInstagramReels()) {
    setTimeout(() => {
      initializeGestureControl();
    }, 2000); // Wait for page to load
  }

  function initializeGestureControl() {
    if (isActive) return;
    
    console.log('Initializing Air Gesture Control...');
    
    // Load MediaPipe scripts
    loadMediaPipeScripts();
  }

  function loadMediaPipeScripts() {
    // Load camera utils
    const cameraScript = document.createElement('script');
    cameraScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js';
    cameraScript.crossOrigin = 'anonymous';
    
    cameraScript.onload = () => {
      // Load hands model
      const handsScript = document.createElement('script');
      handsScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js';
      handsScript.crossOrigin = 'anonymous';
      
      handsScript.onload = () => {
        console.log('MediaPipe loaded successfully');
        startCamera();
      };
      
      handsScript.onerror = () => {
        console.error('Failed to load MediaPipe Hands');
        showError('Failed to load hand tracking. Please refresh the page.');
      };
      
      document.head.appendChild(handsScript);
    };
    
    cameraScript.onerror = () => {
      console.error('Failed to load MediaPipe Camera Utils');
    };
    
    document.head.appendChild(cameraScript);
  }

  async function startCamera() {
    try {
      // Create video element
      videoElement = document.createElement('video');
      videoElement.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        width: 240px;
        height: 180px;
        z-index: 999999;
        border: 3px solid #fff;
        border-radius: 12px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.5);
        transform: scaleX(-1);
      `;
      videoElement.autoplay = true;
      videoElement.playsInline = true;
      
      // Create canvas for hand landmarks
      canvasElement = document.createElement('canvas');
      canvasElement.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        width: 240px;
        height: 180px;
        z-index: 1000000;
        pointer-events: none;
        transform: scaleX(-1);
      `;
      canvasElement.width = 640;
      canvasElement.height = 480;
      
      // Create gesture UI
      createGestureUI();
      
      document.body.appendChild(videoElement);
      document.body.appendChild(canvasElement);
      document.body.appendChild(gestureUI);
      
      // Request camera access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480 } 
      });
      
      videoElement.srcObject = stream;
      await videoElement.play();
      
      setupHandTracking();
      isActive = true;
      
      updateGestureUI('👋 Hand tracking active', '#4ade80');
      
    } catch (error) {
      console.error('Camera access error:', error);
      showError('Camera access denied. Please allow camera permissions and refresh.');
    }
  }

  function createGestureUI() {
    gestureUI = document.createElement('div');
    gestureUI.style.cssText = `
      position: fixed;
      top: 210px;
      right: 20px;
      width: 240px;
      background: rgba(0,0,0,0.85);
      color: white;
      padding: 12px;
      border-radius: 8px;
      z-index: 999999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 13px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    `;
    gestureUI.innerHTML = `
      <div style="font-weight: 600; margin-bottom: 8px;">✨ Gesture Controls</div>
      <div style="font-size: 11px; line-height: 1.6; opacity: 0.9;">
        <div>👆 Swipe up/down to scroll</div>
        <div>❤️ Touch thumb + index to like</div>
      </div>
      <div id="gesture-status" style="margin-top: 10px; padding: 6px; background: rgba(255,255,255,0.1); border-radius: 4px; text-align: center; font-weight: 500;">
        Waiting for hand...
      </div>
    `;
  }

  function updateGestureUI(message, color = '#ffffff') {
    const status = document.getElementById('gesture-status');
    if (status) {
      status.textContent = message;
      status.style.color = color;
    }
  }

  function setupHandTracking() {
    hands = new Hands({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
      }
    });
    
    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.5
    });
    
    hands.onResults(onHandResults);
    
    camera = new Camera(videoElement, {
      onFrame: async () => {
        await hands.send({ image: videoElement });
      },
      width: 640,
      height: 480
    });
    
    camera.start();
  }

  function onHandResults(results) {
    // Clear canvas
    const ctx = canvasElement.getContext('2d');
    ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
      updateGestureUI('🖐️ Show your hand', '#94a3b8');
      lastSwipeY = null;
      heartGestureFrames = 0;
      return;
    }
    
    const landmarks = results.multiHandLandmarks[0];
    
    // Draw hand landmarks
    drawHandLandmarks(ctx, landmarks);
    
    // Detect gestures
    detectSwipeGesture(landmarks);
    detectHeartGesture(landmarks);
  }

  function drawHandLandmarks(ctx, landmarks) {
    // Draw connections
    const connections = [
      [0,1],[1,2],[2,3],[3,4], // Thumb
      [0,5],[5,6],[6,7],[7,8], // Index
      [0,9],[9,10],[10,11],[11,12], // Middle
      [0,13],[13,14],[14,15],[15,16], // Ring
      [0,17],[17,18],[18,19],[19,20], // Pinky
      [5,9],[9,13],[13,17] // Palm
    ];
    
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    
    connections.forEach(([start, end]) => {
      const startPoint = landmarks[start];
      const endPoint = landmarks[end];
      
      ctx.beginPath();
      ctx.moveTo(startPoint.x * canvasElement.width, startPoint.y * canvasElement.height);
      ctx.lineTo(endPoint.x * canvasElement.width, endPoint.y * canvasElement.height);
      ctx.stroke();
    });
    
    // Draw points
    landmarks.forEach((landmark, index) => {
      ctx.beginPath();
      ctx.arc(
        landmark.x * canvasElement.width, 
        landmark.y * canvasElement.height, 
        index === 4 || index === 8 ? 6 : 4,
        0, 
        2 * Math.PI
      );
      ctx.fillStyle = index === 4 || index === 8 ? '#f43f5e' : '#4ade80';
      ctx.fill();
    });
  }

  function detectSwipeGesture(landmarks) {
    const indexTip = landmarks[8];
    const currentY = indexTip.y;
    const currentTime = Date.now();
    
    if (lastSwipeY !== null && currentTime - lastSwipeTime > 800) {
      const deltaY = currentY - lastSwipeY;
      
      if (Math.abs(deltaY) > 0.15) {
        if (deltaY < 0) {
          // Swipe up - next reel
          scrollToNextReel();
          updateGestureUI('⬆️ Scrolling up', '#60a5fa');
          lastSwipeTime = currentTime;
        } else {
          // Swipe down - previous reel
          scrollToPreviousReel();
          updateGestureUI('⬇️ Scrolling down', '#60a5fa');
          lastSwipeTime = currentTime;
        }
        
        setTimeout(() => {
          updateGestureUI('👋 Ready for gesture', '#4ade80');
        }, 1000);
      }
    }
    
    lastSwipeY = currentY;
    if (!lastSwipeTime) lastSwipeTime = currentTime;
  }

  function detectHeartGesture(landmarks) {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    
    const distance = Math.sqrt(
      Math.pow(thumbTip.x - indexTip.x, 2) +
      Math.pow(thumbTip.y - indexTip.y, 2)
    );
    
    if (distance < 0.08) {
      heartGestureFrames++;
      
      if (heartGestureFrames > 10) {
        const currentTime = Date.now();
        if (currentTime - lastLikeTime > 2000) {
          likeCurrentReel();
          updateGestureUI('❤️ Liked!', '#f43f5e');
          lastLikeTime = currentTime;
          
          setTimeout(() => {
            updateGestureUI('👋 Ready for gesture', '#4ade80');
          }, 1500);
        }
      }
    } else {
      heartGestureFrames = 0;
    }
  }

  function scrollToNextReel() {
    // Try multiple methods
    
    // Method 1: Arrow key
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      keyCode: 40,
      code: 'ArrowDown',
      bubbles: true,
      cancelable: true
    }));
    
    // Method 2: Scroll
    setTimeout(() => {
      window.scrollBy({
        top: window.innerHeight,
        behavior: 'smooth'
      });
    }, 100);
  }

  function scrollToPreviousReel() {
    // Method 1: Arrow key
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      keyCode: 38,
      code: 'ArrowUp',
      bubbles: true,
      cancelable: true
    }));
    
    // Method 2: Scroll
    setTimeout(() => {
      window.scrollBy({
        top: -window.innerHeight,
        behavior: 'smooth'
      });
    }, 100);
  }

  function likeCurrentReel() {
    // Try multiple selectors for like button
    const selectors = [
      'svg[aria-label="Like"]',
      'svg[aria-label="Unlike"]',
      '[aria-label="Like"]',
      'button[type="button"] svg[aria-label="Like"]'
    ];
    
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        const button = element.closest('button') || element.parentElement;
        if (button && element.getAttribute('aria-label') === 'Like') {
          button.click();
          console.log('Reel liked!');
          return;
        }
      }
    }
    
    console.log('Like button not found');
  }

  function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: rgba(239, 68, 68, 0.95);
      color: white;
      padding: 20px 30px;
      border-radius: 12px;
      z-index: 9999999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    `;
    errorDiv.textContent = message;
    document.body.appendChild(errorDiv);
    
    setTimeout(() => {
      errorDiv.remove();
    }, 5000);
  }

  console.log('Instagram Air Gesture Controller loaded');
})();

// ============================================
// INSTALLATION INSTRUCTIONS:
// ============================================
// 1. Create a folder called "instagram-gesture-controller"
// 2. Create these 2 files inside:
//    - manifest.json
//    - content.js
// 3. Open Chrome and go to: chrome://extensions/
// 4. Enable "Developer mode" (top right toggle)
// 5. Click "Load unpacked"
// 6. Select your "instagram-gesture-controller" folder
// 7. Navigate to instagram.com/reels
// 8. Allow camera permissions when prompted
// 9. Start gesturing!
//
// GESTURES:
// - Swipe hand up = scroll to next reel
// - Swipe hand down = scroll to previous reel  
// - Touch thumb tip to index finger tip = like the reel