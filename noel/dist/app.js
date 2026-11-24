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
  const message = $('#camera-message');
  let cameraState = 'off', session = 0, stream = null, worker = null;
  let sampleTimer, framePending = false, useVideoFrames, sentAt = 0, lastVideoTime = -1;
  let recentModes = [];
  function showCamera(state, text = '') {
    cameraState = state;
    status.dataset.state = state;
    status.querySelector('span').textContent = {off:'手势未开启',loading:'正在开启手势',on:'手势识别中'}[state];
    toggle.setAttribute('aria-checked', String(state !== 'off'));
    message.textContent = text;
  }
  function stopCamera(text = '') {
    session++;
    clearTimeout(sampleTimer);
    worker?.terminate();
    worker = null;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;video.srcObject = null;
    framePending = false; recentModes = []; lastVideoTime = -1;
    showCamera('off', text);
  }
  function scheduleSample(delay = 0) {
    clearTimeout(sampleTimer);
    if (cameraState === 'on' && !document.hidden && !framePending) {
      sampleTimer = setTimeout(captureFrame, delay);
    }
  }
  async function captureFrame() {
    if (document.hidden || cameraState !== 'on' || framePending) return;
    if (video.readyState < 2 || video.currentTime === lastVideoTime) {
      scheduleSample(70);
      return;
    }
    lastVideoTime = video.currentTime;
    framePending = true;
    const sender = worker;
    let frame;
    try {
      sentAt = performance.now();
      frame = useVideoFrames ? new VideoFrame(video) : await createImageBitmap(video);
      if (worker !== sender) return;
      if (document.hidden) {framePending = false;return}
      sender.postMessage({frame, timestamp:sentAt}, [frame]);
      frame = null; // Ownership has moved to the worker.
    } catch {
      if (worker !== sender) return;
      if (useVideoFrames && typeof createImageBitmap === 'function') {
        useVideoFrames = false;
        framePending = false;
        scheduleSample(70);
      } else stopCamera('无法读取摄像头画面，请重试或手动切换场景。');
    } finally {
      frame?.close();
    }
  }
  function acceptResult({mode: detected, hasHand}) {
    // Two matching samples out of three tolerate one uncertain classification.
    if (!hasHand) recentModes = [];
    else {
      recentModes.push(detected);
      if (recentModes.length > 3) recentModes.shift();
      if (detected && recentModes.filter(value => value === detected).length >= 2) changeScene(detected);
    }
    const hint = hasHand ? '已检测到手，可握拳或张开手掌。' : '请将整只手放入摄像头画面。';
    if (message.textContent !== hint) message.textContent = hint;
  }
  function startWorker(version) {
    useVideoFrames = typeof VideoFrame === 'function';
    worker = new Worker('./gesture-worker.js', {name:'noel-gestures'});
    function failed() {
      if (version === session) stopCamera('后台手势识别无法运行，可重新开启或在「场景切换」中手动选择。');
    }
    worker.onerror = failed;
    worker.onmessageerror = failed;
    worker.onmessage = ({data}) => {
      if (version !== session) return;
      if (data.type === 'ready') {
        showCamera('on','面向摄像头，保持手势片刻。');
        scheduleSample();
      } else if (data.type === 'result') {
        framePending = false;
        if (document.hidden) return;
        acceptResult(data);
        // At most ten samples per second. Leave breathing room after slow inference.
        const elapsed = performance.now() - sentAt;
        scheduleSample(Math.max(100 - elapsed, Math.min(elapsed, 250)));
      } else failed();
    };
  }
  document.addEventListener('visibilitychange', () => {
    recentModes = [];
    scheduleSample();
  });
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
        facingMode:'user', width:{ideal:480}, height:{ideal:360}, frameRate:{ideal:15}
      }});
      if (version !== session) {incoming.getTracks().forEach(track=>track.stop());return}
      stream = incoming;
      stream.getVideoTracks()[0].addEventListener('ended',()=>{if(version===session)stopCamera('摄像头已断开，可以重新开启。')},{once:true});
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
