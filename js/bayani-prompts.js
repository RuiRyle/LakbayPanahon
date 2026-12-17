// Navigation prepares a question only. The existing chat form remains the only sender.
export const dashboardBayaniPrompts = Object.freeze({
    communities:'How did early Filipino communities work together?',
    trade:'How did seafaring connect early Philippine communities?'
});
const filipinoBayaniPrompts = Object.freeze({
    communities:'Paano nagtulungan ang mga unang pamayanan sa Pilipinas?',
    trade:'Paano napag-ugnay ng paglalayag ang mga unang pamayanan sa Pilipinas?'
});
export function dashboardBayaniPrompt(search, language='en') {
    const key=new URLSearchParams(search).get('prompt');
    const prompts=language==='fil'?filipinoBayaniPrompts:dashboardBayaniPrompts;
    return Object.hasOwn(prompts,key) ? prompts[key] : '';
}
