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
  map.draggable=false;
  zoom.append(map);

  const locator=document.createElement('span');
  locator.className='map-locator';
  locator.setAttribute('aria-hidden','true');
  const overview=new Image(), windowBox=document.createElement('span');
  overview.alt='';
  const parked=document.createElement('i');
  locator.append(overview,windowBox,parked);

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
  // Touch keeps native scrolling and inertia. Mouse drags use the same
  // scroll port, so the overview and the resize anchor follow both.
  let drag,dragged=false;
  zoom.addEventListener('pointerdown',event=>{
    // WebKit can still send a click after capture is lost. Start each
    // press fresh, whether or not the preceding drag generated a click.
    dragged=false;
    if (!locator.isConnected || event.pointerType!=='mouse' || event.button!==0) return;
    zoom.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:body.scrollLeft,top:body.scrollTop};
  });
  zoom.addEventListener('pointermove',event=>{
    if (event.pointerId!==drag?.id) return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if (!dragged) {
      if (Math.hypot(dx,dy)<5) return;
      dragged=true;
      zoom.classList.add('dragging');
    }
    body.scrollTo(drag.left-dx,drag.top-dy);
  });
  function endDrag(event) {
    if (!drag || (event && event.pointerId!==drag.id)) return;
    zoom.classList.remove('dragging');
    if (zoom.hasPointerCapture(drag.id)) zoom.releasePointerCapture(drag.id);
    drag=null;
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) zoom.addEventListener(type,endDrag);

  const resize=new ResizeObserver(centre);
  function resetZoom() {
    endDrag();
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
    if (dragged && event.detail) return;
    if (locator.isConnected) return resetZoom();
    // The tour parks before this handler runs. For a keyboard or controller
    // zoom, follow the parked crew, including a car offset from a gate.
    const bounds=map.getBoundingClientRect();
    const car=zoom.querySelector('.map-car')?.getBoundingClientRect();
    const carX=car ? (car.left+car.width/2-bounds.left)/bounds.width : .5;
    const carY=car ? (car.top+car.height/2-bounds.top)/bounds.height : .5;
    // The crew stays parked while the yellow frame follows the viewport.
    parked.hidden=!car;
    if (car) {
      parked.style.left=100*carX+'%';
      parked.style.top=100*carY+'%';
    }
    x=event.detail ? (event.clientX-bounds.left)/bounds.width : carX;
    y=event.detail ? (event.clientY-bounds.top)/bounds.height : carY;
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
