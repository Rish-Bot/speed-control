// Runs inside the page. Picks the largest loaded video, including ones in shadow DOM.
async function pipInPage(toggle) {
  const videos = [];
  const walk = root => root.querySelectorAll('*').forEach(el => {
    if (el instanceof HTMLVideoElement && el.readyState > 0) videos.push(el);
    if (el.shadowRoot) walk(el.shadowRoot);
  });
  walk(document);
  const area = v => v.clientWidth * v.clientHeight;
  const video = videos.sort((a, b) => area(b) - area(a))[0];
  if (!video) return null;
  let error = '';
  if (toggle) {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch (e) { error = e.message; }
  }
  return { area: area(video) + 1, floating: !!document.pictureInPictureElement, error };
}
