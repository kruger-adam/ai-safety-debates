// The questions, used by the page and by the reply emails. Don't change an existing id: answers are stored against it.
const A5=['Strongly disagree','Somewhat disagree','Neither agree nor disagree','Somewhat agree','Strongly agree'];
export const Q=[
{id:'pace-pause',g:'Messaging',k:'Position',t:'Pace or pause',s:'“Pace” is better language than “pause” for the AI safety movement.',o:A5},
{id:'si-statement',g:'Messaging',k:'Position',t:'Signing the Statement on Superintelligence',s:'Signing the Statement on Superintelligence is a good thing.',o:A5,n:'The statement calls for a prohibition on developing superintelligence until there is broad scientific consensus that it can be done safely and controllably, and strong public buy-in.',l:['Read the statement','https://superintelligence-statement.org']},
{id:'lead-extinction',g:'Messaging',k:'Position',t:'Leading with extinction risk',s:'The AI safety movement should lead with extinction risk, as opposed to job loss, harm to children, scams, etc.',o:A5},
{id:'chips',g:'Governments',k:'Position',t:'Chip exports to China',s:'The U.S. should restrict AI chip exports to China.',o:A5},
{id:'us-pause',g:'Governments',k:'Position',t:'U.S. pauses unilaterally',s:'The U.S. should unilaterally pause frontier AI development.',o:A5},
{id:'treaty',g:'Governments',k:'Forecast',t:'A U.S.–China treaty',s:'A U.S.–China treaty on AI is more likely than not.',o:A5},
{id:'who-leads',g:'Governments',k:'Position',t:'Companies or government in the lead',s:'It’s better for frontier AI development to be led by government than by private companies.',o:A5},
{id:'lab-pause',g:'Labs',k:'Position',t:'One lab pauses unilaterally',s:'An individual frontier U.S. lab should unilaterally pause.',o:A5},
{id:'quit-labs',g:'Labs',k:'Position',t:'Quitting frontier labs',s:'People at frontier labs should quit, whatever their role.',o:A5,n:'Put another way: are there any net-positive roles at frontier labs right now?'},
{id:'public-consent',g:'Labs',k:'Position',t:'Building without public support',s:'Labs should build superintelligence if they think it’s safe, even if most of the public isn’t on board.',o:A5,r:'public-stop'},
{id:'public-stop',g:'Labs',k:'Position',t:'Stopping when the public says no',s:'An AI company should not continue AI development, regardless of what competitors do, if the majority of the public has made clear it does not want development to continue.',o:A5,r:'public-consent'},
{id:'anthropic-mistake',g:'Labs',k:'Look-back',t:'Was creating Anthropic a mistake',s:'At the current moment, it looks like the creation of Anthropic was a mistake.',o:A5},
{id:'anthropic-better',g:'Labs',k:'Position',t:'Anthropic vs. OpenAI and Google on safety',s:'Anthropic is approaching safety meaningfully better than OpenAI and Google.',o:A5,r:'anthropic-mistake'},
{id:'open-weights',g:'Labs',k:'Position',t:'Open or closed frontier models',s:'It’s better for models at the frontier to be open than closed.',o:A5,n:'Open means the model’s weights are published, so anyone can download, run and change it.'},
{id:'alignment-research',g:'Alignment',k:'Position',t:'Is alignment research net good',s:'Alignment research is net good for the world.',o:A5,n:'This may come down to how likely you think it is that superintelligence is inherently too risky to pursue.',r:'alignment-difficulty'},
{id:'alignment-difficulty',g:'Alignment',k:'Forecast',t:'How hard alignment will be',s:'Alignment is likely to be hard.',o:A5,r:'alignment-research'},
{id:'ai-does-alignment',g:'Alignment',k:'Forecast',t:'AI doing the alignment work',s:'AI systems can do most of the alignment work needed for superintelligence.',o:A5,r:'alignment-difficulty'},
{id:'detect-deception',g:'Alignment',k:'Forecast',t:'Knowing smarter AI won’t deceive us',s:'We’ll likely find a way to be sure that smarter-than-human AIs won’t deceive us.',o:A5}
];
