// Remember a point on the illustration, not a pixel offset. A change of
// orientation can resize both the scroll port and the enlarged sheet.
export function mapZoom(panel,map) {
  const body=panel.querySelector('#panel-body');
  const title=panel.querySelector('#panel-title');
  const zoom=document.createElement('button');
  zoom.type='button';
  zoom.className='map-zoom';
  zoom.setAttribute('aria-pressed','false');
  zoom.setAttribute('aria-label','Agrandir le circuit');
  zoom.append(map);

  const locator=document.createElement('span');
  locator.className='map-locator';
  locator.setAttribute('aria-hidden','true');
  const overview=new Image(), windowBox=document.createElement('span');
  overview.alt='';
  locator.append(overview,windowBox);

  // An unavailable poster may switch to its illustrated route while open.
  map.addEventListener('load',()=>{
    if (locator.isConnected && overview.src!==map.src) overview.src=map.src;
  });
  let x,y,width,height,left,top,sheetWidth,sheetHeight;
  function draw() {
    left=body.scrollLeft;
    top=body.scrollTop;
    windowBox.style.left=100*left/sheetWidth+'%';
    windowBox.style.top=100*top/sheetHeight+'%';
  }
  function pan() {
    // A layout change can clamp the scroll position before ResizeObserver.
    // Only replace the anchor on axes the player actually moved.
    if (width!==body.clientWidth || height!==body.clientHeight) return;
    if (body.scrollLeft!==left) x=(body.scrollLeft+width/2)/sheetWidth;
    if (body.scrollTop!==top) y=(body.scrollTop+height/2)/sheetHeight;
    draw();
  }
  function centre() {
    if (!zoom.isConnected || !panel.open || !locator.isConnected) return;
    width=body.clientWidth;
    height=body.clientHeight;
    sheetWidth=map.clientWidth;
    sheetHeight=map.clientHeight;
    body.scrollTo(x*sheetWidth-width/2,y*sheetHeight-height/2);
    windowBox.style.width=100*width/sheetWidth+'%';
    windowBox.style.height=100*height/sheetHeight+'%';
    draw();
  }
  const resize=new ResizeObserver(centre);
  function resetZoom() {
    resize.disconnect();
    body.removeEventListener('scroll',pan);
    panel.removeEventListener('close',onClose);
    locator.remove();
    zoom.setAttribute('aria-pressed','false');
  }
  function onClose() {
    if (!panel.open || !panel.contains(zoom)) resetZoom();
  }
  zoom.addEventListener('click',event=>{
    if (locator.isConnected) return resetZoom();
    // The tour parks before this handler runs. For a keyboard or controller
    // zoom, follow the parked crew, including a car offset from a gate.
    const bounds=map.getBoundingClientRect();
    const car=!event.detail && zoom.querySelector('.map-car')?.getBoundingClientRect();
    x=event.detail ? (event.clientX-bounds.left)/bounds.width :
      car ? (car.left+car.width/2-bounds.left)/bounds.width : .5;
    y=event.detail ? (event.clientY-bounds.top)/bounds.height :
      car ? (car.top+car.height/2-bounds.top)/bounds.height : .5;
    zoom.focus({preventScroll:true});
    zoom.setAttribute('aria-pressed','true');
    overview.src=map.src;
    title.append(locator);
    centre();
    resize.observe(body);
    body.addEventListener('scroll',pan);
    panel.addEventListener('close',onClose);
  });
  return {zoom,resetZoom};
}
