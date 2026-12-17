import {filipinoGuidanceLabel} from './student-guidance-language.js';
import {filipinoJourneyLabel} from './student-journey-language.js';
import {filipinoMapLabel} from './student-map-language.js';
import {filipinoStoryLabel} from './student-story-language.js';
import {filipinoQuizLabel} from './student-quiz-language.js';
import {filipinoChallengeLabel} from './student-challenge-language.js';
// Filipino labels for the shared student shell and home page.
const labels = new Map([
    ["A TOPIC FROM YOUR JOURNEY","PAKSA MULA SA PAGLALAKBAY MO"],
    ["Review Lesson Scenes","Balikan ang mga Tagpo"],
    ["Revisit Lesson","Balikan ang Aralin"],
    ["Try Targeted Practice","Subukang Magsanay"],
    ["Start Targeted Practice","Simulan ang Pagsasanay"],
    ["Continue Targeted Practice","Ituloy ang Pagsasanay"],
    ["Your latest mission quiz identified this topic for review. A completed mission can still have topics to strengthen.","Batay sa huling pagsusulit mo, makatutulong kung babalikan mo ang paksang ito kahit tapos na ang misyon."],
    ["Recommended from your quiz","Batay sa pagsusulit mo"],
    ["Recommended from practice","Batay sa pagsasanay mo"],
    ["Review recommended","Balikan ang paksa"],
    ["Lesson revisited","Nabalikan na ang aralin"],
    ["Practice in progress","Nagsasanay pa"],
    ["Practice goal reached","Naabot ang layunin"],
    ["Different questions","Iba’t ibang tanong"],
    ["Successful practice rounds","Mga matagumpay na pagsasanay"],
    ["Easy question","Madaling tanong"],
    ["Medium question","Katamtamang tanong"],
    ["Hard question","Mahirap na tanong"],
    ["Still needed","Kailangan pa"],
    ["First-try answers count. A new mistake restarts these goals.","Unang sagot ang binibilang. Kapag nagkamali, magsisimula ulit ang bilang."],
    ["More saved practice is needed to check this goal.","Magsanay pa para makita kung naabot mo ang layunin."],
    ["DAILY CHALLENGE COMPLETE","TAPOS NA ANG HAMON NGAYON"],
    ["No additional XP awarded","Walang dagdag na XP"],
    ["Next challenge at midnight, Philippine time.","Ang susunod na hamon ay sa hatinggabi, oras sa Pilipinas."],
    ["Keep exploring","Magpatuloy"],
    ["A moment before you continue","Bago ka magpatuloy"],
    ["A message for your journey","Mensahe para sa iyo"],
    ["Done","Tapos na"],
    ["New teacher feedback","May bagong puna ang guro mo"],
    ["OK","Sige"],
    ["Okay","Sige"],
    ["Loading…","Sandali lang…"],
    ["Your saved review evidence currently shows no topics needing extra practice. Retry the main quiz when ready; practice alone does not complete the mission.","Handa ka nang sumubok ulit. Tapusin ang pagsusulit para makumpleto ang misyon."],
    ["This attempt changed or expired. Reopen today’s challenge to check the latest saved result.","Nagbago o natapos na ang pagsubok. Buksan ulit ang hamon para makita ang resulta."],
    ["The save could not be confirmed. Check today’s result before trying again.","Tingnan muna ang resulta ngayon bago sumubok ulit."],
    ["Home","Simula"],
    ["← Home","← Simula"],
    ["← Chapter Map","← Mapa ng mga Kabanata"],
    ["Chart your journey through history","Tuklasin ang kasaysayan sa mapa"],
    ["TOTAL EXPERIENCE","KABUUANG XP"],
    ["Journey shortcuts","Mga direktang link sa paglalakbay"],
    ["Museum collections","Mga koleksiyon sa museo"],
    ["Your journey finish line","Pagtatapos ng paglalakbay mo"],
    ["Preparing your settings...","Inihahanda ang mga setting mo..."],
    ["My Journey","Aking Paglalakbay"],
    ["Chapter Map","Mapa ng mga Kabanata"],
    ["Chapter map","Mapa ng mga Kabanata"],
    ["My Class","Aking Klase"],
    ["My class","Aking klase"],
    ["Discovery Museum","Museo ng mga Tuklas"],
    ["Settings","Mga Setting"],
    ["My Profile","Aking Profile"],
    ["Log Out","Mag-log out"],
    ["Log out","Mag-log out"],
    ["Logging out...","Nagla-log out…"],
    ["Unable to log out. Please try again.","Hindi makapag-log out. Subukan ulit."],
    ["Explore History","Tuklasin ang Kasaysayan"],
    ["Learning Support","Tulong sa Pag-aaral"],
    ["My Account","Aking Account"],
    ["Student navigation","Mga pahina ng mag-aaral"],
    ["Open navigation","Buksan ang menu"],
    ["Close navigation","Isara ang menu"],
    ["Skip to main content","Pumunta sa pangunahing nilalaman"],
    ["LEARNING SPACE","SILID-ARALAN"],
    ["Philippine History","Kasaysayan ng Pilipinas"],
    ["PHILIPPINE HISTORY","KASAYSAYAN NG PILIPINAS"],
    ["Student Journey","Paglalakbay ng Mag-aaral"],
    ["Era Overview","Tungkol sa Panahon"],
    ["Mission Journey","Paglalakbay sa Misyon"],
    ["Lesson","Aralin"],
    ["Mission Quiz","Pagsusulit sa Misyon"],
    ["Adaptive Practice","Pagsasanay na Angkop sa Iyo"],
    ["Chapter Challenge","Hamon sa Kabanata"],
    ["Journey Finale","Pagtatapos ng Paglalakbay"],
    ["Total experience points","Kabuuang XP"],
    ["Edit my profile and avatar","Baguhin ang aking profile at avatar"],
    ["Open my profile","Buksan ang aking profile"],
    ["Your preferences","Mga pinili mo"],
    ["Notifications","Mga Abiso"],
    ["Close notifications","Isara ang mga abiso"],
    ["Checking for updates…","Tinitingnan ang mga bagong balita…"],
    ["No new class updates.","Walang bagong balita sa klase."],
    ["Your teacher added a task","May bagong gawain mula sa guro mo"],
    ["Your teacher replied","Sumagot ang guro mo"],
    ["Class announcements updated","May bagong anunsyo sa klase"],
    ["New activity assigned","May bagong gawain"],
    ["Activity due within 24 hours","Ipasa ang gawain sa loob ng 24 oras"],
    ["Activity deadline changed","Nagbago ang oras ng pagpasa"],
    ["Activity deadline removed","Inalis ang takdang oras ng pagpasa"],
    ["Activity cancelled","Kinansela ang gawain"],
    ["Activity closed","Tapos na ang gawain"],
    ["Feedback on your explanation","Puna sa iyong paliwanag"],
    ["Open My Class","Buksan ang Aking Klase"],
    ["Refresh","I-refresh"],
    ["Some updates could not load. Use Refresh to check again.","May mga abisong hindi lumabas. Pindutin ang I-refresh."],
    ["Updates could not load. Use Refresh to try again.","Hindi lumabas ang mga abiso. Pindutin ang I-refresh."],
    ["Showing the newest updates. Open My Class to see more.","Ito ang mga bagong abiso. Buksan ang Aking Klase para makita ang iba."],
    ["Your name request","Hiling mong baguhin ang pangalan"],
    ["Your teacher kept your current name. Ask your teacher for help if it’s still wrong.","Hindi binago ng guro ang pangalan mo. Kung mali pa rin, humingi ng tulong sa guro."],
    ["Couldn’t check name requests. Reload to try again.","Hindi makita ang hiling mo. Buksan ulit ang pahina."],
    ["General announcement","Pangkalahatang anunsyo"],
    ["Important notice","Mahalagang abiso"],
    ["Maintenance","Pag-aayos ng sistema"],
    ["System update","Balita sa sistema"],
    ["System notices","Mga abiso ng sistema"],
    ["Checking system notices…","Tinitingnan ang mga abiso ng sistema…"],
    ["No current system notices.","Walang bagong abiso ang sistema."],
    ["Waiting for a connection to check system notices…","Hinihintay ang koneksyon para makita ang mga abiso…"],
    ["System notices could not load. Use Refresh to try again.","Hindi lumabas ang mga abiso ng sistema. Pindutin ang I-refresh."],
    ["From your teacher","Mula sa guro mo"],
    ["Class announcement","Anunsyo sa klase"],
    ["Class announcements","Mga anunsyo sa klase"],
    ["Announcement","Anunsyo"],
    ["Announcement text","Nilalaman ng anunsyo"],
    ["Close announcement","Isara ang anunsyo"],
    ["Got it","Naintindihan ko"],
    ["View activities","Mga gawain"],
    ["Class activities","Mga gawain sa klase"],
    ["Checking your class activities…","Tinitingnan ang mga gawain sa klase…"],
    ["Some activities could not load. Check My Class.","May mga gawaing hindi lumabas. Tingnan ang Aking Klase."],
    ["No activities posted yet. You can keep exploring your missions!","Wala pang gawain. Maaari ka munang magpatuloy sa mga misyon mo!"],
    ["EXPLORER","MANLALAKBAY"],
    ["Loading XP progress...","Kinukuha ang XP mo…"],
    ["Loading next level...","Tinitingnan ang susunod na antas…"],
    ["Loading explorer rewards...","Kinukuha ang mga gantimpala…"],
    ["Your next step","Susunod mong hakbang"],
    ["Your next learning step","Susunod mong hakbang sa pag-aaral"],
    ["LOADING YOUR JOURNEY","INIHAHANDA ANG PAGLALAKBAY MO"],
    ["Finding your next lesson","Hinahanap ang susunod mong aralin"],
    ["Checking where you left off…","Hinahanap kung saan ka huminto…"],
    ["Choose your avatar","Piliin ang avatar mo"],
    ["You can change it later in My Profile.","Puwede mo itong palitan sa Aking Profile."],
    ["Preview avatars","Tingnan ang mga avatar"],
    ["Maybe later","Mamaya na"],
    ["Saving your choice...","Sine-save ang pinili mo…"],
    ["We could not save this choice. Try again, or start your mission.","Hindi na-save ang pinili mo. Subukan ulit o simulan ang misyon."],
    ["Daily Challenge","Hamon Ngayong Araw"],
    ["One history question each day.","Isang tanong sa kasaysayan araw-araw."],
    ["Today's reward","Gantimpala ngayon"],
    ["Loading Daily Challenge...","Inihahanda ang hamon…"],
    ["Today's challenge complete","Natapos mo ang hamon ngayon"],
    ["Come back tomorrow for another discovery.","Bumalik bukas para sa panibagong tuklas."],
    ["Start Challenge","Simulan ang Hamon"],
    ["Check Daily Challenge","Tingnan ang Hamon"],
    ["Explore more","Tumuklas pa"],
    ["Your explorer tools","Mga gamit sa paglalakbay"],
    ["Browse chapters","Tingnan ang mga kabanata"],
    ["Choose a destination","Pumili ng pupuntahan"],
    ["Pick a chapter","Pumili ng kabanata"],
    ["Evidence Journal","Talaan ng mga Pahiwatig"],
    ["Read clues you saved","Basahin ang mga pahiwatig na itinabi mo"],
    ["See your badges and artifacts","Tingnan ang mga tsapa at artifact mo"],
    ["Let’s Practice","Magsanay Tayo"],
    ["Try a tricky topic again","Balikan ang mahirap na paksa"],
    ["Ask Bayani","Magtanong kay Bayani"],
    ["Get help with a lesson","Humingi ng tulong sa aralin"],
    ["My progress","Aking pag-unlad"],
    ["Experience","Karanasan"],
    ["Missions Completed","Mga Natapos na Misyon"],
    ["Badges Earned","Mga Nakuhang Tsapa"],
    ["Explorer Level","Antas ng Manlalakbay"],
    ["Loading...","Sandali lang…"],
    ["CHAPTER TRAIL","LANDAS NG MGA KABANATA"],
    ["My chapters","Mga kabanata ko"],
    ["Finish a chapter to unlock the next one.","Tapusin ang kabanata para mabuksan ang susunod."],
    ["Loading your lessons...","Inihahanda ang mga aralin mo…"],
    ["YOUR GUIDE","GABAY MO"],
    ["Your Philippine history helper","Katulong mo sa kasaysayan ng Pilipinas"],
    ["What would you like to know?","Ano ang gusto mong malaman?"],
    ["Choose a question or start your own chat.","Pumili ng tanong o magsimula ng usapan."],
    ["Try asking","Subukang itanong"],
    ["How did early communities work together?","Paano nagtulungan ang mga sinaunang pamayanan?"],
    ["How did seafaring connect communities?","Paano pinag-ugnay ng paglalayag ang mga pamayanan?"],
    ["Chat with Bayani AI","Kausapin si Bayani AI"],
    ["Keep your name, address, and other personal details private.","Huwag ibigay ang pangalan, tirahan at iba pang personal na detalye mo."],
    ["My collection","Aking koleksyon"],
    ["Collect badges and artifacts as you explore.","Mangolekta ng mga tsapa at artifact sa paglalakbay mo."],
    ["FROM CHAPTERS","MULA SA MGA KABANATA"],
    ["Badges","Mga tsapa"],
    ["Loading saved badges...","Kinukuha ang mga tsapa…"],
    ["FROM MISSIONS","MULA SA MGA MISYON"],
    ["Artifacts","Mga artifact"],
    ["Loading saved artifacts...","Kinukuha ang mga artifact…"],
    ["Visit the museum","Bisitahin ang museo"],
    ["MEMORY CHALLENGE","HAMON SA MEMORYA"],
    ["Do you remember?","Naaalala mo pa ba?"],
    ["Try a question from an earlier lesson.","Sagutin ang tanong mula sa nakaraang aralin."],
    ["Finding a topic from your journey...","Hinahanap ang paksang nabasa mo na…"],
    ["Give tricky topics another try.","Subukan ulit ang mahihirap na paksa."],
    ["Check again","Tingnan ulit"],
    ["Ready for the chapter challenge","Handa ka na sa hamon ng kabanata"],
    ["More lessons are being prepared","May inihahanda pang mga aralin"],
    ["More lessons are being prepared.","May inihahanda pang mga aralin."],
    ["Saved place unavailable","Hindi makita kung saan ka huminto"],
    ["Ready to start the story","Handa ka nang simulan ang kuwento"],
    ["Story finished","Tapos na ang kuwento"],
    ["Story in progress","Ipinagpapatuloy ang kuwento"],
    ["Mission quiz","Pagsusulit sa misyon"],
    ["Practice","Pagsasanay"],
    ["Chapter challenge","Hamon sa kabanata"],
    ["Review before retrying the quiz","Magbalik-aral bago sumubok ulit"],
    ["Ready to retry the quiz","Handa ka nang sumubok ulit"],
    ["Missions in this chapter","Mga misyon sa kabanata"],
    ["Furthest scene reached","Pinakamalayong tagpong narating"],
    ["Submitted once","Isang beses nang naipasa"],
    ["Started. No submission yet.","Nasimulan na. Hindi pa naipasa."],
    ["Not taken yet","Hindi pa nasusubukan"],
    ["Quiz for this mission","Pagsusulit sa misyong ito"],
    ["Latest score on this quiz","Huling marka sa pagsusulit"],
    ["Saved story position","Huling tagpo sa kuwento"],
    ["We could not load your journey. Check your connection and try again.","Hindi makita ang paglalakbay mo. Suriin ang koneksyon at subukan ulit."],
    ["Retry Loading Journey","Buksan ulit ang Paglalakbay"],
    ["Loading your journey…","Inihahanda ang paglalakbay mo…"],
    ["Lessons unavailable","Wala pang aralin"],
    ["Your learning journey is being prepared.","Inihahanda ang iyong paglalakbay."],
    ["No lessons are currently available. Check back soon.","Wala pang aralin. Bumalik mamaya."],
    ["Earlier chapters required","Unahin ang mga nakaraang kabanata"],
    ["Complete the earlier chapters to continue.","Tapusin muna ang mga nakaraang kabanata."],
    ["Open your learning path to see the requirements. You can still revisit completed lessons.","Tingnan sa mapa ang kailangan mong tapusin. Puwede mong balikan ang mga aralin."],
    ["View Learning Path","Tingnan ang Mapa"],
    ["You completed all available chapters!","Natapos mo ang lahat ng kabanata!"],
    ["Your progress stays with you. Revisit a lesson, explore your collection, and keep your discoveries fresh.","Naka-save ang pag-unlad mo. Balikan ang mga aralin o tingnan ang koleksyon mo."],
    ["Celebrate My Journey","Ipagdiwang ang Aking Paglalakbay"],
    ["Chapters completed","Mga natapos na kabanata"],
    ["Missions completed","Mga natapos na misyon"],
    ["Revisit This Topic","Balikan ang Paksang Ito"],
    ["Revisit Your Latest Era","Balikan ang Huling Panahon"],
    ["Review Chapters","Balikan ang mga Kabanata"],
    ["Historical Chapter","Kabanata sa Kasaysayan"],
    ["Review This Chapter","Balikan ang Kabanata"],
    ["Explore Your Collection","Tingnan ang Koleksyon Mo"],
    ["Choose an Era","Pumili ng Panahon"],
    ["Chapter","Kabanata"],
    ["Mission","Misyon"],
    ["Chapter update","Balita sa kabanata"],
    ["Chapter mission completion","Mga natapos na misyon sa kabanata"],
    ["Resume Practice","Ituloy ang Pagsasanay"],
    ["Continue your saved questions and adaptive practice progress.","Ituloy ang mga tanong at pagsasanay na na-save mo."],
    ["Review Lesson","Balikan ang Aralin"],
    ["Resume Quiz","Ituloy ang Pagsusulit"],
    ["Retry Mission Quiz","Ulitin ang Pagsusulit"],
    ["Targeted Practice","Pagsasanay sa Paksa"],
    ["Resume Lesson","Ituloy ang Aralin"],
    ["Open Story Recap","Tingnan ang Buod"],
    ["Resume Story","Ituloy ang Kuwento"],
    ["Continue Mission","Ituloy ang Misyon"],
    ["Start your first mission","Simulan ang unang misyon mo"],
    ["Open the quiz to pick up where you left off.","Buksan ang pagsusulit para maituloy ito."],
    ["Your lesson is complete. Open it to start the mission quiz.","Tapos na ang aralin. Buksan ito para makapagsulit."],
    ["Open the lesson to return to your saved scene.","Buksan ang aralin para balikan ang huling tagpo."],
    ["Review Missed Topics","Balikan ang mga Paksa"],
    ["Resume Chapter Challenge","Ituloy ang Hamon"],
    ["Take Chapter Challenge","Simulan ang Hamon"],
    ["Explore Other Chapters","Tingnan ang Ibang Kabanata"],
    ["Your progress","Pag-unlad mo"],
    ["Chapter progress","Pag-unlad sa kabanata"],
    ["Some saved resume or practice details are temporarily unavailable. Open your mission to check your saved work.","Hindi makita ang ilang detalye. Buksan ang misyon para tingnan ang na-save mo."],
    ["Refresh Saved Guidance","Tingnan ulit ang Gabay"],
    ["What will I learn?","Ano ang matututuhan ko?"],
    ["Start Mission","Simulan ang Misyon"],
    ["Start My First Mission","Simulan ang Unang Misyon"],
    ["INTRODUCTION","PANIMULA"],
    ["HISTORY CHAPTER","KABANATA SA KASAYSAYAN"],
    ["Lessons being prepared","Inihahanda ang mga aralin"],
    ["Complete earlier chapters to unlock","Tapusin muna ang mga naunang kabanata"],
    ["Preparing","Inihahanda"],
    ["Locked","Naka-lock"],
    ["Earned","Nakuha na"],
    ["You’re here","Narito ka"],
    ["Open","Buksan"],
    ["Revisit","Balikan"],
    ["Your lessons are being prepared. Open the Chapter Map to see what is available.","Inihahanda ang mga aralin. Tingnan ang Mapa ng mga Kabanata."],
    ["Unavailable","Hindi pa magagamit"],
    ["Not loaded","Hindi nakuha"],
    ["Retry Level Settings","Tingnan ulit ang Antas"],
    ["We could not finish loading your dashboard. Your saved progress is unchanged.","Hindi lumabas ang buong pahina. Ligtas ang na-save mong pag-unlad."],
    ["Retry Loading Dashboard","Buksan ulit ang pahina"],
    ["Level settings unavailable","Hindi makita ang antas"],
    ["Level settings could not be loaded.","Hindi nakuha ang detalye ng antas."],
    ["Retry mission count","Bilangin ulit ang mga misyon"],
    ["Retry badge count","Bilangin ulit ang mga tsapa"],
    ["Loading your review topics...","Kinukuha ang mga paksang babalikan…"],
    ["Finish your first mission. Later, you can come back here for a memory challenge.","Tapusin ang unang misyon. Bumalik dito para subukan ang hamon sa memorya."],
    ["We couldn’t load a question. Choose Check again below to retry.","Hindi lumabas ang tanong. Pindutin ang Tingnan ulit."],
    ["We couldn’t check your earlier lessons. Choose Check again below to retry.","Hindi makita ang mga nakaraang aralin. Pindutin ang Tingnan ulit."],
    ["Nothing to practice right now. Your next quiz will help us find topics to try again.","Wala pang kailangang sanayin. Pagkatapos ng susunod na pagsusulit, tingnan ang mga paksa rito."],
    ["We couldn’t load your topics. Choose Check again to retry.","Hindi lumabas ang mga paksa. Pindutin ang Tingnan ulit."],
    ["Your lessons could not load. Retry from Continue Journey.","Hindi lumabas ang mga aralin. Subukan ulit sa Aking Paglalakbay."],
    ["Your chapter badges will appear here.","Dito makikita ang mga tsapa mo sa bawat kabanata."],
    ["Look here for artifacts you find on missions.","Dito makikita ang mga artifact mula sa mga misyon."],
    ["Your earned badges will appear here as you learn.","Dito makikita ang mga tsapang nakuha mo."],
    ["Your earned artifacts will appear here as you learn.","Dito makikita ang mga artifact na nakuha mo."],
    ["Some earned items are unavailable here. Open Collections to check.","Tingnan sa koleksyon mo ang iba pang nakuha mo."],
    ["Loading saved collection...","Kinukuha ang koleksyon mo…"],
    ["Collection preview could not load. Refresh or open Collections; your earned items are unchanged.","Hindi makita ang koleksyon. I-refresh ang pahina. Ligtas ang mga nakuha mo."],
    ["Practise This Topic","Magsanay sa Paksang Ito"],
    ["Review Missed Topic","Balikan ang Paksa"],
    ["You revisited the lesson. Try practice to check your understanding, then retry the mission quiz.","Nabalikan mo na ang aralin. Magsanay muna, saka ulitin ang pagsusulit."],
    ["First revisit the lesson for a missed topic. Then try practice and return to the mission quiz.","Balikan muna ang aralin. Magsanay at ulitin ang pagsusulit."],
    ["Keep exploring. A short memory check will appear here after you have had time to learn a topic.","Magpatuloy sa paglalakbay. May maikling hamon dito pagkaraan ng ilang aralin."],
    ["Another Memory Clue","Isa Pang Pahiwatig"],
    ["Try Memory Practice","Magsanay sa Pag-alala"],
    ["Revisit the story clue, then try practice to check your memory.","Balikan ang pahiwatig sa kuwento at subukang magsanay."],
    ["DAILY QUESTION","TANONG NGAYON"],
    ["Preparing today's challenge...","Inihahanda ang hamon ngayon…"],
    ["Today's question will appear here.","Dito lalabas ang tanong ngayon."],
    ["REWARD","GANTIMPALA"],
    ["Submit Answer","Ipasa ang Sagot"],
    ["No challenge available","Wala pang hamon"],
    ["Check back later for another Philippine History challenge.","Bumalik mamaya para sa bagong hamon sa kasaysayan ng Pilipinas."],
    ["Retry Daily Challenge","Subukan ulit ang Hamon"],
    ["Today's Challenge Complete!","Tapos na ang Hamon Ngayon!"],
    ["Today's discovery is complete!","Natapos mo ang pagtuklas ngayon!"],
    ["A new Daily Challenge awaits tomorrow.","May bagong hamon bukas."],
    ["Keep exploring your lessons today.","Ituloy ang mga aralin mo ngayon."],
    ["Already completed today","Natapos na ngayong araw"],
    ["Saving your answer…","Sine-save ang sagot mo…"],
    ["Save unconfirmed.","Hindi matiyak kung na-save."],
    ["Reopen daily challenge","Buksan ulit ang hamon"],
    ["Save unconfirmed","Hindi matiyak kung na-save"],
    ["Reopen Challenge","Buksan ulit ang Hamon"],
    ["Check Saved Result","Tingnan ang na-save na resulta"],
    ["Checking for your saved result…","Kinukuha ang resulta…"],
    ["Correct answer","Tamang sagot"],
    ["Explanation","Paliwanag"],
    ["Loading the daily challenge...","Inihahanda ang hamon…"],
    ["Choose one answer, then submit.","Pumili ng isang sagot at ipasa ito."],
    ["Daily challenge complete.","Natapos mo ang hamon ngayon."],
    ["Unable to load today’s challenge.","Hindi lumabas ang hamon ngayon."],
    ["Correct! Your result is saved","Tama! Na-save ang resulta mo"],
    ["Your saved result was found","Nakita ang na-save mong resulta"],
    ["Try Again","Subukan Ulit"],
    ["Try again","Subukan ulit"],
    ["Close","Isara"],
    ["Back","Bumalik"],
    ["Cancel","Kanselahin"],
    ["Continue","Magpatuloy"],
    ["Sign in","Mag-log in"],
    ["Return to Sign In","Bumalik sa Pag-log In"],
    ["Unable to check your account","Hindi masuri ang account mo"],
    ["Your session is still signed in. Check your connection and try again.","Naka-log in ka pa rin. Suriin ang koneksyon at subukan ulit."],
    ["NEXT REWARD · LOCKED","SUSUNOD NA GANTIMPALA"],
    ["View Level Rewards","Tingnan ang mga Gantimpala"],
    ["All level rewards unlocked","Nakuha mo na ang lahat ng gantimpala sa mga antas"],
    ["Keep building your history journey!","Ituloy ang paglalakbay sa kasaysayan!"],
    ["Level rewards will appear when your saved level is available.","Lalabas ang mga gantimpala kapag nakita na ang antas mo."],
    ["Level progress","Pag-unlad sa antas"],
    ["Revisit Story Clue","Balikan ang Pahiwatig sa Kuwento"],
    ["Close Daily Challenge","Isara ang Hamon Ngayong Araw"],
    ["Daily Challenge unavailable","Hindi pa mabuksan ang hamon"],
    ["Check your connection and try again.","Suriin ang koneksyon at subukan ulit."],
    ["No challenge is available right now.","Wala pang hamon ngayon."]
]);

const patterns = [
    [/^\+(\d+) XP earned today$/, '+$1 XP ngayong araw'],
    [/^(\d+) day streak$/, '$1 araw na sunod-sunod'],
    [/^(\d+) of (\d+) practice questions answered correctly on the first try in your latest attempts\.$/, 'Sa huli mong pagsasanay, tama agad ang $1 sa $2 sagot mo.'],
    [/^A chapter you can revisit: (.+)$/, 'Puwede mong balikan ang $1'],
    [/^A topic to revisit: (.+)\. Start with the lesson, then use practice to check your understanding\.$/, 'Balikan ang $1. Basahin muna ang aralin, saka magsanay.'],
    [/^Remember what you learned in (.+)\? (Try one quick question, then revisit the clue or practise more\.|Revisit the story clue, then try practice to check your memory\.) This card does not change your saved progress or rewards\.$/,
        (_,title,step)=>'Naaalala mo pa ba ang natutuhan mo sa '+title+'? '+(step.startsWith('Try')?'Sagutin ang tanong, saka balikan ang pahiwatig o magsanay.':'Balikan ang pahiwatig at subukang magsanay.')+' Hindi mababago ang pag-unlad o mga gantimpala mo.'],
    [/^Good thinking! /, 'Magaling! '],
    [/^Have another look at the clue\. /, 'Tingnan ulit ang pahiwatig. '],
    [/^(Mission quiz|Practice|Chapter challenge) · Question (\d+)(?: of (\d+))?$/, (_,kind,n,total)=>labels.get(kind)+' · Tanong '+n+(total?' sa '+total:'')],
    [/^(Mission quiz|Practice|Chapter challenge) in progress$/, (_,kind)=>'Itinutuloy ang '+labels.get(kind).toLowerCase()],
    [/^Saved at Scene (\d+) of (\d+)/, 'Na-save sa tagpo $1 sa $2'],
    [/^Saved scene · /, 'Na-save na tagpo · '],
    [/^Saved story spot: /, 'Huling tagpo sa kuwento: '],
    [/^Remember what you learned in /, 'Naaalala mo pa ba ang natutuhan mo sa '],
    [/^Level (\d+)$/, 'Antas $1'],
    [/^(\d+) XP until Level (\d+)$/, '$1 XP pa bago ang Antas $2'],
    [/^\+([\d,]+) XP since your last dashboard visit$/, '+$1 XP mula noong huli mong pagbisita'],
    [/^Unlocks at Level (\d+) · ([\d,]+) XP to go$/, 'Makukuha sa Antas $1 · $2 XP pa'],
    [/^Unlocks at Level (\d+)$/, 'Makukuha sa Antas $1'],
    [/^CHAPTER (\d+)$/, 'KABANATA $1'],
    [/^Mission (\d+) of (\d+)$/, 'Misyon $1 sa $2'],
    [/^(\d+) of (\d+) completed$/, '$1 sa $2 ang natapos'],
    [/^(\d+) \/ (\d+) missions completed$/, '$1 / $2 misyon ang natapos'],
    [/^About (\d+) minutes$/, 'Mga $1 minuto'],
    [/^Page (\d+) of (\d+)$/, 'Pahina $1 sa $2'],
    [/^Scene (\d+) of (\d+)$/, 'Tagpo $1 sa $2'],
    [/^Submitted (\d+) times$/, 'Naipasa nang $1 beses'],
    [/^Saved checkpoint · Question (\d+)$/, 'Huling na-save · Tanong $1'],
    [/^Saved at question (\d+) of (\d+)\.$/, 'Na-save sa tanong $1 sa $2.'],
    [/^Mission completion: (.+)$/, 'Mga natapos na misyon sa $1'],
    [/^Notifications, (\d+) (?:new|updates?)$/, 'Mga abiso, $1 bago'],
    [/^(\d+) (?:new|updates?)$/, '$1 bago'],
    [/^(\d+) of (\d+)$/, '$1 sa $2'],
    [/^Your teacher approved your request\. Your name is now (.+)\.$/, 'Pumayag ang guro mo. Ang pangalan mo ngayon ay $1.'],
    [/^Waiting for your teacher to check your name — (.+)$/, 'Hinihintay ang pagsusuri ng guro sa pangalan mo — $1'],
    [/^Daily question · (.+)$/, 'Tanong ngayon · $1']
];

export function filipinoLabel(value) {
    const text = value.trim().replace(/\s+/g,' ');
    if (!text) return value;
    let translated = labels.get(text);
    if (!translated) {
        for (const [pattern,replacement] of patterns) {
            if (pattern.test(text)) {
                translated = text.replace(pattern,replacement);
                break;
            }
        }
    }
    return translated ? value.replace(/\S[\s\S]*\S|\S/,()=>translated) : value;
}

// Translate only interface labels. Never replace a container's HTML or
// recreate buttons, links, form fields or puzzle answers.
const shared = '#studentJoinScreen,#shellLoading,.student-profile-dialog,.student-profile-saved-dialog,.name-fix-dialog,.explorer-level-celebration,.student-loading-body,.bayani-narration-button,.sidebar,.topbar,.student-skip-link,.student-notifications,.notice-reader,.student-auth-recovery,#lakbayDialogTitle,.lakbay-dialog-actions button,.lakbay-dialog-caption,#lakbayDialogMessage';
const authored = [
    '.student-class-card h2','.class-teacher-name strong','.class-description','.student-class-select option',
    '.class-assignment-guidance p','.class-announcement h4','.class-announcement-body','.class-feedback-body','.recognition-teacher',
    '.leaderboard-name strong','.evidence-journal-card > h3','.evidence-journal-card > p',
    '.bayani-message.user p','.bayani-message-content','.bayani-history-open strong','.bayani-history-preview',
    '#reviewQuestionText','#reviewQuestionOptions button','.student-saved-name strong','.profile-login strong',
    '.name-fix-dialog strong','#settingsStudentUsername','#languageForm','#languageEyebrow',
    'script','style','svg','[translate="no"]','#studentFirstName','#topStudentName',
    '.profile-info strong','[data-student-avatar]','.home-task strong','.system-title',
    '.reader-content h2','.reader-content h3','.reader-content p',
    '.student-notification-list .student-notification-detail',
    '.hq-chapter-description','#homeLearningTrail h3','.home-lesson-preview p',
    '#dailyChallengeQuestion','.daily-challenge-option','.return-recall-prompt','.return-recall-options',
    '.hq-token-name','.learning-application-choice',
    '#storyText p','#storyDecisionChoices','#quickCheckChoices','#storyClueHuntChoices',
    '#storyDecisionSituation','#storyDecisionQuestion','#quickCheckQuestion','#storyClueHuntPrompt',
    '#storyKeyTermDefinition','#historicalInsightText','#storyVisualCaption','.lesson-glossary dd',
    '.lesson-goal li','.lesson-explanation p','.lesson-image-dialog figcaption'
].join(',');
const attributes = ['aria-label','title','aria-valuetext','placeholder','data-bayani-prompt'];
let observer;
const originals = new WeakMap();
let contentRevision = 0, unmountContent;
function syncLearningLanguage(language) {
    const revision = ++contentRevision;
    unmountContent?.();
    unmountContent = null;
    if ((language !== 'fil' && !document.body.matches('.mission-quiz-web,.challenge-web-page')) || (!document.body.matches(
        '.student-home-page,.classroom-refined-page,.atlas-explore-page,.era-detail-page,.chapter-overview-page,.story-web-page,.mission-quiz-web,.practice-web-page,.challenge-web-page,.explorer-journal-page,.discovery-museum-page,.explorer-profile-page'
    ) && !document.querySelector('.journey-finale-content'))) return;
    const host = document.querySelector('#student-main,.chapter-challenge-page');
    if (!host) return;
    Promise.all([import('./student-content-language.js'),import('./learning-fil.js')])
        .then(([renderer, catalog]) => {
            if (revision === contentRevision && host.isConnected) {
                unmountContent = renderer.mountLearningLanguage(host, catalog.default, language);
            }
        }).catch(() => console.warn('Learning translation unavailable. Keeping original content.'));
}
const day = new Intl.DateTimeFormat('fil-PH',{day:'numeric',month:'short',timeZone:'Asia/Manila'});
const deadline = new Intl.DateTimeFormat('fil-PH',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'});
const posted = new Intl.DateTimeFormat('fil-PH',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'});

export function applyStudentInterface(language) {
    if (document.body.dataset.role !== 'student') return;
    syncLearningLanguage(language);
    if (document.getElementById('studentJoinScreen')) document.documentElement.lang=language;
    const home = document.body.classList.contains('student-home-page');
    const story = document.body.classList.contains('story-web-page');
    const challenge = document.body.classList.contains('challenge-web-page');
    const assessment = challenge ? 'Chapter Challenge' : document.body.matches('.mission-quiz-web') ? 'Mission Quiz'
        : document.body.matches('.practice-web-page') ? 'Adaptive Practice' : '';
    const journeyTitle = document.body.matches('.atlas-explore-page') ? 'Chapter Map'
        : document.body.matches('.era-detail-page') ? 'Era Overview'
        : document.body.matches('.chapter-overview-page') ? 'Mission Journey' : '';
    const journalPage = document.body.matches('.explorer-journal-page') ? 'My Journey'
        : document.body.matches('.discovery-museum-page') ? 'Achievements'
        : document.body.matches('.classroom-refined-page') ? 'My Class'
        : document.querySelector('.journey-finale-content') ? 'Journey Finale' : '';
    if (journalPage) {
        document.title = (language === 'fil' ? filipinoJourneyLabel(journalPage) : journalPage)+' | LakbayPanahon';
        document.documentElement.lang = language;
    }
    const guidancePage = document.body.matches('.bayani-chat-page') ? 'Bayani AI'
        : document.body.matches('.explorer-profile-page') ? 'My Profile'
        : document.body.matches('.student-settings-page') ? 'Settings' : '';
    if (guidancePage) {
        document.title = (language === 'fil' ? filipinoLabel(guidancePage) : guidancePage)+' | LakbayPanahon';
        document.documentElement.lang = language;
    }
    const scope = shared + (guidancePage ? ',#student-main' : journalPage ? ',#student-main,.museum-exhibit' : home ? ',#explorerHome,#dailyChallengeModal' : journeyTitle ? ',#student-main,#atlasPreview'
        : story ? ',#student-main,.lesson-image-dialog' : challenge ? ',.chapter-challenge-page' : assessment ? ',#student-main' : '');
    if (assessment) {
        document.title = (language === 'fil' ? (challenge ? filipinoMapLabel(assessment) : filipinoQuizLabel(assessment)) : assessment)+' | LakbayPanahon';
        document.documentElement.lang = language;
    }
    if (story) {
        document.title = (language === 'fil' ? 'Aralin' : 'Lesson')+' | LakbayPanahon';
        document.documentElement.lang = language;
    }
    if (journeyTitle) {
        document.title = (language === 'fil' ? filipinoMapLabel(journeyTitle) : journeyTitle)+' | LakbayPanahon';
        document.documentElement.lang = language;
    }
    const filipino = language === 'fil';
    observer?.disconnect();
    observer = null;
    if (home) {
        document.title = filipino ? 'Simula | LakbayPanahon' : 'Student Dashboard | LakbayPanahon';
        document.documentElement.lang = language;
    }

    function update(node, attr) {
        const el = attr ? node : node.parentElement;
        if (!el || !el.closest(scope) || el.closest(authored)) return;
        if (el.closest('textarea') && attr !== 'placeholder') return;
        if (challenge && el.closest('#challengeQuestionText,.challenge-option-text,.matching-label,.challenge-choice.has-choice .challenge-choice-text,option:not([value=""]),.challenge-evidence-card h4,.challenge-evidence-card p,.challenge-review-item h4,.challenge-review-answer strong')) return;
        if (assessment && el.closest('.quiz-review-item h4,.quiz-review-answer strong,.quiz-briefing-guide li,#practiceAiHintResponse,#historicalClueText,#flagReviewPanel button > span:not([class])')) return;
        const value = attr ? el.getAttribute(attr) : node.data;
        if (!value?.trim()) return;
        if (!attr && el.matches('.home-task span') && node !== el.lastChild) return;
        if (!attr && el.matches('.home-task span') && !el.dataset.due) return;
        const saved = originals.get(node);
        const original = saved?.[attr]?.translated === value ? saved[attr].value : value;
        if (el.matches('#profilePageName,#profilePageFirstName,#profilePageMiddleName,#profilePageLastName,#profilePageSuffix,#profilePageUsername,#profilePageEmail')
            && !['Not provided','Not available','Loading your profile...'].includes(original)) return;
        let next = original;
        if (filipino) {
            if (el.matches('.notice-reader[aria-label]') && attr === 'aria-label') return;
            if (el.matches('.notice-reader header span') && original.startsWith('From ')) {
                next = original==='From your teacher' ? 'Mula sa guro mo' : 'Mula kay '+original.slice(5);
            } else if (!attr && el.matches('.student-notification-date') && Number(el.dataset.time)) {
                next = day.format(Number(el.dataset.time));
            } else if (!attr && el.matches('.home-task span,#homeClassHint,.student-notification-due') && Number(el.dataset.due)) {
                next = original.replace(/^Due (.+?) PH time/,()=> 'Ipasa sa '+deadline.format(Number(el.dataset.due))+' (oras sa Pilipinas)');
            } else if (!attr && el.matches('.system-posted,.reader-content time') && el.dateTime) {
                next = posted.format(new Date(el.dateTime))+' (oras sa Pilipinas)';
            } else {
                if (journalPage && !el.closest('.topbar,.sidebar,.student-notifications,.notice-reader')) {
                    next = filipinoJourneyLabel(original);
                    if (next === original) next = filipinoMapLabel(original);
                    if (next === original) next = filipinoStoryLabel(original);
                    if (next === original) next = filipinoQuizLabel(original);
                }
                if (assessment && !el.closest('.topbar,.sidebar,.student-notifications,.notice-reader')) {
                    const upcoming = original.match(/^Available next: (.+)\.$/);
                    if (challenge) next = filipinoChallengeLabel(original);
                    if (next === original) next = upcoming ? 'Susunod: '+filipinoMapLabel(upcoming[1])+'.' : filipinoQuizLabel(original);
                    if (next === original) next = filipinoStoryLabel(original);
                    if (next === original) next = filipinoMapLabel(original);
                }
                if ((journeyTitle || story) && el.closest('#student-main,#atlasPreview,.lesson-image-dialog') && !el.closest('.topbar')) {
                    if (story) next = filipinoStoryLabel(original);
                    if (next === original) next = filipinoMapLabel(original);
                }
                if (next === original && ((guidancePage && el.closest('#student-main')) || el.closest('#studentJoinScreen,.student-profile-dialog,.name-fix-dialog'))) {
                    next = filipinoJourneyLabel(original);
                    if (next === original) next = filipinoMapLabel(original);
                    if (next === original) next = filipinoStoryLabel(original);
                }
                if (next === original) next = filipinoLabel(original);
                if (next === original) next = filipinoGuidanceLabel(original);
            }
        }
        if (next === value) return;
        if (filipino) originals.set(node,{...saved,[attr]:{value:original,translated:next}});
        if (attr) el.setAttribute(attr,next);
        else node.data = next;
    }

    function scan(root) {
        if (root.nodeType === Node.TEXT_NODE) return update(root,'');
        if (root.nodeType !== Node.ELEMENT_NODE || root.matches(authored)) return;
        if (!root.closest(scope) && !root.querySelector(scope)) return;
        if (root.matches('.sidebar,.topbar,.student-notifications,.notice-reader,.student-skip-link')) root.lang=language;
        const walk = document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            {acceptNode:n=>n.nodeType===1 && n.matches(authored) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
        do {
            const n = walk.currentNode;
            if (n.nodeType===3) update(n,'');
            else for (const attr of attributes) if (n.hasAttribute(attr)) update(n,attr);
        } while (walk.nextNode());
    }
    document.querySelectorAll(scope).forEach(scan);
    if (!filipino) return;
    // Cards and the inbox are rendered asynchronously. Process only the nodes
    // that changed, including newly created notification dialogs.
    observer = new MutationObserver(records=>{
        for (const change of records) {
            if (change.type==='attributes') update(change.target,change.attributeName);
            else if (change.type==='characterData') update(change.target,'');
            else for (const child of change.addedNodes) scan(child);
        }
    });
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
}
