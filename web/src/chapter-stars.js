function starCount(total) {
  return total+(total===1?' étoile':' étoiles')+' sur 3';
}

export function previewStars(button) {
  const stars=button.querySelector('.gp-stars')?.cloneNode(true);
  if (!stars) return;
  stars.removeAttribute('aria-hidden');
  stars.setAttribute('role','img');
  stars.setAttribute('aria-label',starCount(Number(button.dataset.stars)));
  return stars;
}

export function chapterScore(chapter, medals) {
  const total=chapter.objectives.filter(goal=>medals.includes(goal.id)).length;
  return {total,label:starCount(total)};
}

export function showChapterScore(button, score, description) {
  // Changing drivers or moving between tracks does not change saved medals.
  if (button.dataset.stars===String(score.total)) return;
  button.dataset.stars=score.total;
  if (description) button.setAttribute('aria-description',score.label+' · '+description);
  let stars=button.querySelector('.gp-stars');
  if (!stars) {
    const ns='http://www.w3.org/2000/svg';
    stars=document.createElementNS(ns,'svg');
    stars.setAttribute('viewBox','0 0 54 18');
    stars.setAttribute('aria-hidden','true');
    stars.classList.add('gp-stars');
    for (let i=0;i<3;i++) {
      const path=document.createElementNS(ns,'path');
      path.setAttribute('transform','translate('+18*i+' 0)');
      path.setAttribute('d','M9 1.6 11.3 6.3 16.6 7 12.8 10.7 13.7 16 9 13.5 4.3 16 5.2 10.7 1.4 7 6.7 6.3Z');
      stars.append(path);
    }
    button.append(stars);
  }
  for (let i=0;i<3;i++) stars.children[i].classList.toggle('earned',i<score.total);
}
