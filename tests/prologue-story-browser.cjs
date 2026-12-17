// Run with the same authentication, learning navigation, draft and scoring
// fixtures as the interactive lesson, including its recovery checks.
const scenes = require('../data/prologue-migration.json').writes
    .filter(w => w.path.startsWith('storyScenes/') && w.fields.missionId)
    .map(w => ({id:w.path.split('/')[1], ...w.fields}));

module.exports = `
 scenes=${JSON.stringify(scenes)};
 check(scenes.length===20,'Expected all 20 prologue scenes');
 setLanguage('fil');
 for (let i=0;i<scenes.length;i++) {
    currentSceneIndex=i;
    displayScene();
    await Promise.resolve();
    check(sceneProgressText.textContent==='Tagpo '+(i+1)+' sa '+scenes.length,'Prologue counter missing');
    check(sceneTitle.textContent===getCurrentScene().title,'Roadmap scene title missing');
    check(!storyExplore.hidden&&!storyDecision.hidden,'Roadmap interactions missing');
    const clues=storyExploreChoices.querySelectorAll('button');
    const choices=storyDecisionChoices.querySelectorAll('button');
    check(clues.length===3,'Roadmap clues missing');
    check(choices.length===4,'Roadmap decision choices missing');
    for(const clue of clues) clue.click();
    const correct=[...choices].find(b=>b.textContent.includes(getCurrentScene().decisionCorrectAnswer));
    check(correct,'Roadmap correct choice not rendered');
    correct.click();
    check(completedStoryDecisions.has(getCurrentScene().id)&&!continueStoryButton.disabled,'Roadmap decision cannot complete');
    storyAiExplainButton.click();
    check(!storyAiExplainResponse.hidden,'Roadmap help missing');
 }
 setLanguage('en');
`;
if (require.main === module) require('./story-browser.cjs');
