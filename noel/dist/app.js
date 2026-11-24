(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const settings = $('#settings'), openSettings = $('#open-settings');
  openSettings.addEventListener('click', () => settings.showModal());
  $('#close-settings').addEventListener('click', () => settings.close());
  settings.addEventListener('close', () => openSettings.focus({preventScroll:true}));
  function onBackdrop(event) {
    if (event.target !== settings) return false;
    const {left,right,top,bottom} = settings.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }
  let pressedBackdrop = false;
  settings.addEventListener('pointerdown', event => {pressedBackdrop = onBackdrop(event)});
  settings.addEventListener('click', event => {
    if (pressedBackdrop && onBackdrop(event)) settings.close();
    pressedBackdrop = false;
  });

  const modes = [...document.querySelectorAll('[data-mode]')];
  let mode = 'tree';
  function changeScene(next) {
    if (mode === next) return;
    mode = next;
    window.noelScene.setMode(mode);
    modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === next)));
    $('#particles').setAttribute('aria-label', next === 'tree' ? '淡紫色心形树顶与冰蓝色螺旋粒子圣诞树' : '旋转的蓝紫色粒子星球与倾斜的星环');
  }
  modes.forEach(button => button.addEventListener('click', () => changeScene(button.dataset.mode)));

  const full = $('#fullscreen');
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) full.hidden = true;
  function syncFullscreen() {
    const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    full.title = active ? '退出全屏' : '进入全屏';
    full.setAttribute('aria-label', full.title);
    full.querySelector('use').setAttribute('href', active ? '#i-exit' : '#i-full');
  }
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const element = document.documentElement;
        await (element.requestFullscreen || element.webkitRequestFullscreen).call(element);
      }
    } catch {full.title = '此窗口无法进入全屏'}
  });
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('webkitfullscreenchange', syncFullscreen);

  const audio = $('#audio'), fileInput = $('#audio-file'), trackName = $('#track-name');
  const playButton = $('#play'), musicMessage = $('#music-message');
  const restoreMusic = $('#restore-music'), defaultSource = audio.getAttribute('src'), defaultTitle = trackName.textContent;
  let objectUrl = '', selection = 0, musicTimer;
  audio.volume = .56;
  function notifyMusic(message) {
    clearTimeout(musicTimer);
    musicMessage.textContent = message;
    musicTimer = setTimeout(() => {musicMessage.textContent = ''}, 5000);
  }
  function syncMusic() {
    const playing = !audio.paused && !audio.ended;
    playButton.title = playing ? '暂停背景音乐' : '播放背景音乐';
    playButton.setAttribute('aria-label', playButton.title);
    playButton.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
    $('.music').classList.toggle('playing', playing);
  }
  for (const event of ['play','pause','ended','emptied']) audio.addEventListener(event, syncMusic);
  audio.addEventListener('error', () => notifyMusic('这首音乐无法播放，请选择其他音频。'));
  async function play() {
    try {await audio.play()}
    catch (error) {if (error.name !== 'AbortError') notifyMusic('无法开始播放，请重试或选择其他音乐。')}
    syncMusic();
  }
  playButton.addEventListener('click', () => audio.paused ? play() : audio.pause());
  restoreMusic.addEventListener('click', () => {
    const wasPlaying = !audio.paused;
    ++selection;
    audio.src = defaultSource;
    URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    trackName.textContent = trackName.title = defaultTitle;
    musicMessage.textContent = '';
    restoreMusic.hidden = true;
    $('#choose-music').focus();
    if (wasPlaying) play();
  });
  $('#choose-music').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const version = ++selection;
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      probe.onerror = probe.onloadedmetadata = null;
      probe.removeAttribute('src');probe.load();
      if (version !== selection) {URL.revokeObjectURL(url);return}
      const old = objectUrl;
      objectUrl = url;
      audio.src = url;
      if (old) URL.revokeObjectURL(old);
      trackName.textContent = file.name.replace(/\.[^.]+$/, '') || file.name;
      trackName.title = file.name;
      restoreMusic.hidden = false;
      musicMessage.textContent = '';
      play();
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      if (version === selection) notifyMusic('无法读取这个文件，请选择 MP3、WAV 或其他音频。');
    };
    probe.src = url;
  });

  const video = $('#webcam'), toggle = $('#gesture-toggle'), status = $('#camera-status');
  const message = $('#camera-message'), statusText = status.querySelector('span');
  let cameraState = 'off', session = 0, stream = null, worker = null;
  let cameraTrack = null, frameReader = null, validAfter = 0;
  let sampleTimer, framePending = false, useVideoFrames, sentAt = 0, lastVideoTime = -1;
  let previousCandidate = '', lastFrameTimestamp = null;
  function resetTracking() {
    previousCandidate = '';
    validAfter = performance.now();
    delete status.dataset.hand;
    if (cameraState === 'on') statusText.textContent = '等待画面';
  }
  function showCamera(state, text = '') {
    cameraState = state;
    status.dataset.state = state;
    resetTracking();
    if (state === 'off') statusText.textContent = '手势未开启';
    if (state === 'loading') statusText.textContent = '正在开启手势';
    toggle.setAttribute('aria-checked', String(state !== 'off'));
    message.textContent = text;
  }
  function releaseReader() {
    if (!frameReader) return;
    frameReader.cancel().catch(() => {});
    frameReader.releaseLock();
    frameReader = null;
  }
  function stopCamera(text = '') {
    session++;
    clearTimeout(sampleTimer);
    worker?.terminate();
    worker = null;
    releaseReader();
    cameraTrack = null;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;video.srcObject = null;
    framePending = false; lastVideoTime = -1; lastFrameTimestamp = null;
    showCamera('off', text);
  }
  function scheduleSample(delay = 0) {
    clearTimeout(sampleTimer);
    if (cameraState === 'on' && !document.hidden && !cameraTrack?.muted && !framePending) {
      sampleTimer = setTimeout(captureFrame, delay);
    }
  }
  async function captureFrame() {
    if (document.hidden || cameraState !== 'on' || framePending) return;
    if (!frameReader && (video.readyState < 2 || video.currentTime === lastVideoTime)) {
      scheduleSample(12);
      return;
    }
    lastVideoTime = video.currentTime;
    framePending = true;
    const sender = worker;
    let frame;
    try {
      sentAt = performance.now();
      if (frameReader) {
        const result = await frameReader.read();
        frame = result.value;
        if (worker === sender && result.done) throw new Error('Camera frame stream ended');
      } else {
        frame = useVideoFrames ? new VideoFrame(video) : await createImageBitmap(video);
      }
      if (worker !== sender) return;
      if (document.hidden || cameraTrack?.muted || sentAt < validAfter) {
        framePending = false;
        scheduleSample();
        return;
      }
      // A slow camera can present the same source frame on two sampling ticks.
      if (!frameReader && useVideoFrames && frame.timestamp > 0 && frame.timestamp === lastFrameTimestamp) {
        framePending = false;
        scheduleSample(12);
        return;
      }
      if (useVideoFrames) lastFrameTimestamp = frame.timestamp;
      sender.postMessage({frame, timestamp:sentAt}, [frame]);
      frame = null; // Ownership has moved to the worker.
    } catch {
      if (worker !== sender) return;
      if (frameReader) {
        releaseReader();
        framePending = false;
        scheduleSample();
      } else if (useVideoFrames && typeof createImageBitmap === 'function') {
        useVideoFrames = false;
        framePending = false;
        scheduleSample(12);
      } else stopCamera('无法读取摄像头画面，请重试或手动切换场景。');
    } finally {
      frame?.close();
    }
  }
  function acceptResult({mode: detected, decisive, hasHand}) {
    const presence = hasHand ? 'present' : 'absent';
    if (status.dataset.hand !== presence) {
      status.dataset.hand = presence;
      statusText.textContent = hasHand ? '手已入镜' : '未检测到手';
      message.textContent = hasHand ? '已检测到手，可握拳或张开手掌。' : '请将整只手放入摄像头画面。';
    }
    if (hasHand && detected && (decisive || detected === previousCandidate)) changeScene(detected);
    previousCandidate = hasHand ? detected : '';
  }
  function startWorker(version, cpuOnly = false) {
    useVideoFrames = typeof VideoFrame === 'function';
    const activeWorker = new Worker(cpuOnly ? './gesture-worker.js?cpu' : './gesture-worker.js', {name:'noel-gestures'});
    worker = activeWorker;
    function failed() {
      if (version === session && worker === activeWorker) stopCamera('后台手势识别无法运行，可重新开启或在「场景切换」中手动选择。');
    }
    worker.onerror = failed;
    worker.onmessageerror = failed;
    worker.onmessage = ({data}) => {
      if (version !== session || worker !== activeWorker) return;
      if (data.type === 'retry-cpu' && !cpuOnly) {
        // Start a fresh WASM runtime after a failed GPU graph.
        activeWorker.terminate();
        clearTimeout(sampleTimer);
        framePending = false;
        showCamera('loading','正在切换到兼容识别模式…');
        try {startWorker(version, true)} catch {failed()}
      } else if (data.type === 'ready') {
        // Read the camera's newest frame directly when the browser exposes the track processor.
        if (!frameReader && typeof MediaStreamTrackProcessor === 'function' && useVideoFrames) {
          try {
            frameReader = new MediaStreamTrackProcessor({track:cameraTrack, maxBufferSize:1}).readable.getReader();
          } catch {frameReader = null}
        }
        showCamera('on','面向摄像头，保持手势片刻。');
        scheduleSample();
      } else if (data.type === 'result') {
        framePending = false;
        if (document.hidden || cameraTrack?.muted) return;
        if (sentAt >= validAfter) acceptResult(data);
        // Take the newest frame as soon as the worker has capacity.
        const elapsed = performance.now() - sentAt;
        const interval = data.hasHand ? 1000 / 30 : 50;
        scheduleSample(Math.max(3, interval - elapsed));
      } else failed();
    };
  }
  function refreshTracking() {
    resetTracking();
    scheduleSample();
  }
  document.addEventListener('visibilitychange', refreshTracking);
  async function startCamera() {
    if (location.protocol === 'file:' || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showCamera('off','请通过本地启动脚本或 HTTPS 页面开启摄像头。');return;
    }
    const version = ++session;
    showCamera('loading','请允许浏览器使用摄像头。');
    try {
      if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' ||
          (typeof VideoFrame !== 'function' && typeof createImageBitmap !== 'function')) {
        stopCamera('此浏览器不支持后台手势识别，可在「场景切换」中手动选择。');
        return;
      }
      const incoming = await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:'user', width:{ideal:480}, height:{ideal:360}, frameRate:{ideal:30}
      }});
      if (version !== session) {incoming.getTracks().forEach(track=>track.stop());return}
      stream = incoming;
      cameraTrack = stream.getVideoTracks()[0];
      cameraTrack.onmute = cameraTrack.onunmute = () => {if (version === session) refreshTracking()};
      cameraTrack.addEventListener('ended',()=>{if(version===session)stopCamera('摄像头已断开，可以重新开启。')},{once:true});
      video.srcObject = stream;
      await video.play();
      if (version !== session) return;
      showCamera('loading','正在加载本地手势模型…');
      startWorker(version);
    } catch (error) {
      if (version !== session) return;
      const explanations = {
        NotAllowedError:'未获得摄像头权限。可在浏览器中允许摄像头，或在「场景切换」中手动选择。',
        NotFoundError:'未找到摄像头。可以在「场景切换」中手动选择。',
        NotReadableError:'摄像头正被占用或无法读取，请稍后再试。'
      };
      stopCamera(explanations[error.name] || '手势识别暂时无法启动，请重试或在「场景切换」中手动选择。');
    }
  }
  toggle.addEventListener('click',()=>cameraState === 'off' ? startCamera() : stopCamera());
  window.addEventListener('pagehide',()=>{stopCamera();audio.pause()});
})();
