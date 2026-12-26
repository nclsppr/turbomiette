// A special shares its scenery with a classic circuit, but has its own
// title, artwork and gates. Always follow the event, including after a resume.
export function cupCourses(catalog,mode) {
  if (mode==='season') return catalog.season.stages;
  return catalog.cups[mode]?.map(id=>catalog.tracks.find(track=>track.id===id));
}

// One point per win. A championship can last more than three rounds.
// Keep this in step with RaceEngine.pointsToWin (see test-progression).
export const championshipTarget = 3;

// Read the target separately from the number of races already played.
// French uses the singular for zero, English only for one.
export function championshipWins(points,language) {
  if (language==='en') return points+(points===1?' round won':' rounds won')+' out of '+championshipTarget;
  return points+(points<2?' manche gagnée':' manches gagnées')+' sur '+championshipTarget;
}

export function cupRound(catalog,state) {
  if (state.mode==='championship' && state.phase==='finished' && state.winnerID) {
    const champion=state.racers.find(car=>car.id===state.winnerID);
    if (champion) return {champion};
  }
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
