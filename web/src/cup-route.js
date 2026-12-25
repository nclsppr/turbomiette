// A special shares its scenery with a classic circuit, but has its own
// title, artwork and gates. Always follow the event, including after a resume.
export function cupCourses(catalog,mode) {
  if (mode==='season') return catalog.season.stages;
  return catalog.cups[mode]?.map(id=>catalog.tracks.find(track=>track.id===id));
}

export function cupRound(catalog,state) {
  const courses = cupCourses(catalog,state.mode);
  if (!courses) return;
  const current = state.seasonStatus?.stageID ?? state.track;
  const index = courses.findIndex(course=>course.id===current);
  if (index<0) return;
  return {
    number:index+1, total:courses.length,
    label:'Manche '+(index+1)+'/'+courses.length,
    next:state.phase==='roundOver' ? courses[index+1] : undefined,
    champion:state.phase==='finished' ? state.racers.find(car=>car.id===state.winnerID) : undefined
  };
}
