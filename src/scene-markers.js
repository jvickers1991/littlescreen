// ─────────────────────────────────────────────────────────────────────────────
// Scene warnings for checked films: which moments parents may want to skip or
// warn about, and roughly where they fall. Set by hand, never by the AI.
//
// Which moments are listed starts from the checked film's BBFC-based
// scary_moments (src/fixed-scores.js), filled out from its published plot
// summary. Where it falls
// comes from the published plot summary: `p` is how far through the summary
// the event is described (0–100), read off the summary on the date below, and
// the position shown is the band `p` falls in (see bandFor). A plot summary
// spends its words unevenly, so this is a rough guide only: "early on", not a
// minute. `p: null` means the summary doesn't place it; the page then says
// "Somewhere in the film". A film with no reliable source has no entry.
// ─────────────────────────────────────────────────────────────────────────────

export const SCENE_MARKERS_CHECKED = "2026-12-20";

export function bandFor(p) {
  if (p == null) return null;
  if (p <= 5) return "opening";
  if (p < 33) return "early";
  if (p < 67) return "middle";
  if (p < 85) return "late";
  return "ending";
}

const WIKI = (page) => ({ name: "Wikipedia plot summary", url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.replace(/ /g, "_"))}#Plot` });

// film(wikiPage, [[id, type, p, what], ...])
function film(page, rows) {
  return {
    checked: SCENE_MARKERS_CHECKED,
    sources: { plot: WIKI(page) },
    moments: rows.map(([id, type, p, what]) => ({ id, type, p, at: bandFor(p), what })),
  };
}

export const SCENE_MARKERS = {
  "my-neighbour-totoro": film("My Neighbor Totoro", [
    ["visit-postponed", "sad", 66, "The girls learn their mum is too ill to come home as planned, and Mei is very upset"],
    ["mei-missing", "separation", 72, "Mei gets lost; everyone searches and fears she has drowned when a child's shoe is found in a pond"],
  ]),
  "the-gruffalo": film("The Gruffalo (film)", [
    ["fox", "peril", 15, "A fox, then an owl and a snake, invite the mouse home to eat him"],
    ["gruffalo-appears", "scary", 56, "The Gruffalo appears for real and says he'll eat the mouse"],
  ]),
  "room-on-the-broom": film("Room on the Broom (film)", [
    ["dragon", "scary", 53, "The broom snaps and the dragon says he'll eat the witch"],
    ["dragon-catches", "peril", 69, "The dragon catches the witch and she faints, until a 'monster' scares him off"],
  ]),
  "winnie-the-pooh": film("Winnie the Pooh (2011 film)", [
    ["backson", "scary", 23, "Owl describes the 'Backson' monster that has supposedly taken Christopher Robin"],
    ["backson-costume", "scary", 60, "Tigger in a Backson costume frightens Piglet and chases him"],
  ]),
  "paddington": film("Paddington (film)", [
    ["earthquake", "death", 15, "An earthquake destroys Paddington's home and Uncle Pastuzo dies"],
    ["break-in", "peril", 66, "Millicent breaks into the house to catch Paddington and a fire starts"],
    ["museum", "scary", 84, "Millicent drugs Paddington at the museum to stuff him"],
  ]),
  "paddington-2": film("Paddington 2", [
    ["prison", "sad", 13, "Paddington is wrongly arrested and sent to prison"],
    ["train", "peril", 75, "On the runaway train, Paddington is locked in a carriage that is cut loose"],
    ["underwater", "peril", 80, "The carriage sinks into a river with Paddington trapped inside"],
  ]),
  "wall-e": film("WALL-E", [
    ["electrocuted", "fighting", 72, "AUTO electrocutes WALL-E and throws him down the garbage chute"],
    ["crushed", "peril", 84, "WALL-E is crushed and badly damaged"],
    ["memory-lost", "sad", 89, "WALL-E is repaired but has lost his memory, until EVE brings him back"],
  ]),
  "finding-nemo": film("Finding Nemo", [
    ["barracuda", "death", 2, "A barracuda attacks; Nemo's mum and all but one of the eggs are lost"],
    ["divers", "separation", 17, "Nemo is caught by divers and taken from his dad"],
    ["shark", "scary", 27, "Bruce the shark smells blood and chases Marlin and Dory; mines explode"],
    ["anglerfish", "scary", 47, "An anglerfish with sharp teeth attacks in the dark"],
    ["jellyfish", "peril", 57, "Marlin and Dory are stung in a forest of jellyfish and pass out"],
    ["thinks-dead", "sad", 82, "Marlin believes Nemo is dead"],
  ]),
  "ponyo": film("Ponyo", [
    ["tsunami", "peril", 34, "Ponyo's magic sets off a huge storm and tsunami"],
    ["mum-leaves", "separation", 39, "Sosuke's mum leaves him and Ponyo alone in the storm to check on the care home"],
    ["empty-car", "separation", 69, "Sosuke finds his mum's car empty in the floods"],
    ["captured", "scary", 78, "Ponyo turns back into a fish and her father catches the children"],
  ]),
  "shaun-the-sheep-movie": film("Shaun the Sheep Movie", [
    ["farmer-hurt", "sad", 18, "The farmer bangs his head, ends up in hospital and loses his memory"],
    ["trumper", "scary", 38, "Trumper the animal catcher locks Shaun up in the animal pound"],
    ["quarry", "peril", 64, "Trumper tries to push the shed with the animals into a quarry"],
  ]),
  "the-jungle-book": film("The Jungle Book (1967 film)", [
    ["kaa", "scary", 19, "Kaa the snake hypnotises Mowgli and tries to eat him"],
    ["monkeys", "peril", 34, "Monkeys kidnap Mowgli and take him to King Louie"],
    ["kaa-again", "scary", 63, "Kaa hypnotises Mowgli a second time"],
    ["shere-khan", "fighting", 74, "Shere Khan attacks; Baloo is hurt and seems to be dead, then wakes up"],
  ]),
  "the-little-mermaid": film("The Little Mermaid (1989 film)", [
    ["shark", "scary", null, "A shark chases Ariel and Flounder"],
    ["storm", "peril", 15, "A storm wrecks Eric's ship"],
    ["grotto", "sad", 22, "Triton destroys Ariel's treasures and she sobs"],
    ["ursula", "scary", 26, "Ursula's lair and her eels"],
    ["giant-ursula", "scary", 83, "Ursula grows huge and whips up a storm"],
    ["ursula-dies", "death", 89, "Eric kills Ursula with a ship"],
  ]),
  "beauty-and-the-beast": film("Beauty and the Beast (1991 film)", [
    ["dungeon", "scary", 26, "Maurice is locked in the Beast's dungeon"],
    ["beast-roars", "scary", 43, "The Beast roars at Belle and she runs away"],
    ["wolves", "fighting", 46, "Wolves attack Belle; the Beast fights them off and is hurt"],
    ["mob", "scary", 75, "Gaston leads a mob with torches to kill the Beast"],
    ["stabbed", "death", 83, "Gaston stabs the Beast and falls to his death; the Beast seems to die before he is saved"],
  ]),
  "frozen": film("Frozen (2013 film)", [
    ["anna-hit", "peril", 3, "Elsa's magic hits little Anna by accident"],
    ["parents-die", "death", 13, "The girls' parents die in a shipwreck"],
    ["wolves", "peril", null, "Wolves chase Anna and Kristoff's sledge"],
    ["heart-frozen", "peril", 48, "Elsa freezes Anna's heart by accident"],
    ["snow-monster", "scary", 51, "Marshmallow, a giant snow monster, chases them away"],
    ["hans", "scary", 67, "Hans turns out to be the villain and leaves Anna to freeze"],
    ["frozen-solid", "sad", 85, "Anna freezes solid, then thaws"],
  ]),
  "frozen-ii": film("Frozen 2", [
    ["shipwreck", "sad", 49, "Elsa and Anna find their parents' wrecked ship"],
    ["water-horse", "scary", 55, "Elsa battles the water horse in a rough sea"],
    ["olaf-fades", "sad", 69, "Elsa freezes and Olaf fades away (he comes back)"],
    ["giants", "scary", 78, "Huge rock giants hurl boulders at the dam"],
  ]),
  "toy-story": film("Toy Story", [
    ["out-window", "peril", 24, "Buzz is knocked out of the window and Woody is blamed"],
    ["sids-room", "scary", 43, "Sid takes Woody and Buzz to his house, full of broken 'mutant' toys"],
    ["scud", "scary", 49, "Sid's dog Scud chases the toys"],
    ["buzz-arm", "sad", 55, "Buzz learns he's a toy, tries to fly, falls and his arm breaks off"],
    ["rocket", "peril", 57, "Sid tapes Buzz to a firework rocket to blow him up"],
    ["truck-chase", "peril", 71, "Scud attacks Woody during the chase after the removal van"],
  ]),
  "toy-story-2": film("Toy Story 2", [
    ["nightmare", "scary", 4, "Woody, shelved with a torn arm, has a nightmare about being thrown away"],
    ["stolen", "separation", 9, "Woody is stolen by a toy collector at the yard sale"],
    ["airport", "peril", 72, "The chase through the airport baggage system and onto the plane"],
  ]),
  "toy-story-3": film("Toy Story 3", [
    ["rubbish", "sad", 4, "The toys are put out with the rubbish by mistake and think Andy threw them away"],
    ["lotso-story", "sad", 45, "Lotso's story of being lost and replaced"],
    ["monkey", "scary", null, "The cymbal monkey watching the CCTV at Sunnyside, and Big Baby"],
    ["dumpster", "peril", 60, "Lotso's gang catch the toys at the dumpster and they fall into the rubbish truck"],
    ["incinerator", "peril", 72, "At the dump, the toys slide towards the incinerator and hold hands, expecting to die"],
  ]),
  "toy-story-4": film("Toy Story 4", [
    ["dummies", "scary", 39, "Gabby Gabby's ventriloquist dummies stalk Woody through the antique shop"],
    ["cat", "peril", 59, "The shop owner's cat nearly kills the toys"],
  ]),
  "finding-dory": film("Finding Dory", [
    ["baby-dory", "separation", 0, "Baby Dory is separated from her parents and alone"],
    ["squid", "scary", 22, "A giant squid chases them and nearly eats Nemo"],
    ["parents-gone", "sad", 56, "Dory hears her parents left years ago and believes they are dead"],
    ["truck", "peril", 82, "The lorry chase, ending with the lorry crashing into the sea"],
  ]),
  "monsters-inc": film("Monsters, Inc.", [
    ["cda", "scary", 28, "Chaos when Boo gets loose; the CDA swarm the restaurant"],
    ["randall-plan", "scary", 42, "Randall's plan to force screams out of children with the Scream Extractor"],
    ["boo-taken", "separation", 55, "Waternoose takes Boo and banishes Mike and Sulley"],
    ["extractor", "peril", 65, "Boo is strapped to the Scream Extractor before Sulley saves her"],
    ["door-shredded", "sad", 86, "Boo goes home and her door is shredded, so Sulley can't see her again (until the last scene)"],
  ]),
  "lilo-stitch": film("Lilo & Stitch", [
    ["run-over", "peril", 10, "Stitch is run over by lorries after landing"],
    ["foster-care", "sad", 20, "A social worker warns he'll take Lilo away from her sister; their parents died in a car crash"],
    ["underwater", "peril", 44, "Lilo is pulled underwater while surfing"],
    ["house-destroyed", "peril", 59, "A fight between the aliens blows up the house"],
    ["gantu", "scary", 66, "Captain Gantu captures Lilo in a container and flies off with her"],
  ]),
  "up": film("Up (2009 film)", [
    ["ellie", "death", 19, "The opening montage: Ellie can't have children, falls ill and dies"],
    ["storm", "peril", 36, "A storm throws the flying house about"],
    ["muntz", "scary", 59, "Muntz turns nasty and admits he has killed other travellers"],
    ["dogs", "scary", 61, "Muntz's dogs chase Carl, Russell and Kevin; Kevin is hurt"],
    ["fire", "peril", 66, "Muntz sets fire under the house and takes Kevin"],
    ["airship", "fighting", 82, "The fight on the airship; Muntz falls to his death"],
  ]),
  "luca": film("Luca", [
    ["hunters", "scary", 9, "Luca's parents warn him that humans hunt sea monsters"],
    ["ercole", "scary", 20, "Ercole the bully picks on the boys"],
    ["harpoon", "peril", 63, "Alberto is exposed in the rain and the townsfolk chase the boys with harpoons"],
  ]),
  "inside-out": film("Inside Out", [
    ["cries-at-school", "sad", 15, "Riley cries in front of her new class"],
    ["islands-collapse", "sad", 30, "Riley's personality islands crumble into the Memory Dump"],
    ["clown", "scary", null, "A giant clown in Riley's subconscious"],
    ["bing-bong", "sad", 65, "Bing Bong fades away in the Memory Dump"],
    ["runs-away", "sad", 68, "Riley steals from her mum and runs away on a bus"],
  ]),
  "coco": film("Coco (2017 film)", [
    ["guitar-smashed", "sad", 23, "Miguel's grandmother smashes his guitar"],
    ["skeletons", "scary", 28, "Miguel becomes invisible and meets his skeleton relatives in the Land of the Dead"],
    ["curse", "peril", 35, "Miguel learns he'll stay dead unless he gets a blessing by sunrise; he slowly turns into a skeleton"],
    ["poisoning", "death", 60, "The truth comes out that Ernesto poisoned Héctor"],
    ["sinkhole", "peril", 63, "Miguel and Héctor are thrown into a deep pit"],
    ["fading", "sad", 78, "Héctor starts to fade away as Mamá Coco forgets him"],
  ]),
  "zootropolis": film("Zootopia", [
    ["mr-big", "peril", 28, "Mr Big threatens to drop Judy and Nick into icy water"],
    ["jaguar", "scary", 37, "Manchas the jaguar goes savage and chases Judy and Nick"],
    ["asylum", "scary", 50, "The savage predators locked up in cages"],
    ["nick-attack", "scary", 85, "Bellwether darts Nick and he seems to turn savage and attack Judy (it's a trick)"],
  ]),
  "the-lion-king": film("The Lion King", [
    ["hyenas", "scary", 18, "Hyenas chase Simba and Nala in the elephant graveyard"],
    ["stampede", "death", 32, "The wildebeest stampede; Scar throws Mufasa to his death and Simba finds his body"],
    ["exile", "sad", 38, "Scar blames Simba and tells him to run away; the hyenas chase him"],
    ["scar-fight", "fighting", 77, "Simba fights Scar and the hyenas at Pride Rock in the fire"],
    ["scar-dies", "death", 90, "Scar falls and is attacked by the hyenas"],
  ]),
  "tangled": film("Tangled", [
    ["kidnap", "separation", 9, "Gothel steals baby Rapunzel from her parents"],
    ["cave", "peril", 43, "The dam bursts and Flynn and Rapunzel are trapped in a flooding cave"],
    ["tied-up", "scary", 66, "Flynn is tied up by the thugs and Rapunzel thinks he left her"],
    ["stabbed", "death", 80, "Gothel stabs Flynn"],
    ["gothel-falls", "scary", 89, "Gothel ages rapidly and falls from the tower; Flynn seems to die, then is healed"],
  ]),
  "the-wild-robot": film("The Wild Robot", [
    ["shipwreck", "peril", 0, "Roz washes up on the island after a storm wrecks the ship"],
    ["nest", "death", 14, "Roz crushes a goose nest by accident, killing all but one egg"],
    ["family-truth", "sad", 33, "Brightbill learns Roz killed his family"],
    ["longneck", "death", 59, "Longneck sacrifices himself in the storm"],
    ["snowstorm", "peril", 61, "A deadly winter storm on the island"],
    ["robots", "fighting", 75, "Robots attack the island and start a forest fire"],
  ]),
  "moana": film("Moana (2016 film)", [
    ["te-ka-legend", "scary", 9, "The legend of Te Kā, the lava monster, told to the children"],
    ["reef", "peril", 24, "Moana is overpowered by waves at the reef and her boat is wrecked"],
    ["tala-dies", "death", 36, "Gramma Tala falls ill and dies"],
    ["kakamora", "fighting", 48, "The Kakamora coconut pirates attack the boat"],
    ["tamatoa", "scary", 54, "Tamatoa, the giant crab, in the Realm of Monsters"],
    ["te-ka", "scary", 69, "Te Kā the lava monster attacks"],
  ]),
  "moana-2": film("Moana 2", [
    ["kakamora", "fighting", 36, "The Kakamora capture Moana and her crew"],
    ["clam", "scary", 43, "A giant monster clam swallows the crew"],
    ["ambush", "peril", 55, "Nalo's monsters wreck the boat"],
    ["storm", "peril", 63, "Nalo's violent storm and lightning"],
    ["moana-struck", "death", 78, "Lightning strikes Moana and she appears to die, then is brought back"],
  ]),
  "encanto": film("Encanto", [
    ["pedro", "death", 3, "Abuela's flashback: soldiers force the family from home and her husband is killed"],
    ["cracks", "scary", 21, "Mirabel sees the house cracking"],
    ["dinner", "scary", 49, "The house cracks during the dinner party"],
    ["collapse", "peril", 79, "The house collapses with Mirabel inside"],
    ["runs-away", "sad", 83, "Mirabel runs away, heartbroken"],
  ]),
  "cars": film("Cars", [
    ["tyres-blow", "loud", 13, "McQueen's tyres blow out at the end of a loud race"],
    ["stranded", "separation", 24, "McQueen falls out of his lorry at night and is lost and alone"],
    ["kings-crash", "loud", 82, "The King is knocked into a violent crash in the final race"],
  ]),
  "inside-out-2": film("Inside Out 2", [
    ["vault", "sad", 33, "The new emotions lock Joy and the others away"],
    ["joy-breaks-down", "sad", 59, "Joy breaks down, not knowing how to help Riley"],
    ["panic-attack", "scary", 71, "Anxiety spins out of control and Riley has a panic attack"],
  ]),
  "paddington-in-peru": film("Paddington in Peru", [
    ["lucy-missing", "separation", 16, "Aunt Lucy has gone missing in the jungle"],
    ["shipwreck", "peril", 44, "Hunter throws Gina overboard and the boat is wrecked; Paddington is separated from the Browns"],
    ["hunter-chase", "scary", 69, "Hunter attacks and chases Paddington"],
    ["gunpoint", "scary", 76, "The Reverend Mother holds the Browns at gunpoint"],
    ["temple", "peril", null, "The temple collapses"],
  ]),
  "peter-rabbit": film("Peter Rabbit (film)", [
    ["father", "death", 4, "We hear Mr McGregor killed and ate Peter's father, and their mother has died"],
    ["mcgregor-dies", "death", 16, "Mr McGregor catches Peter, then collapses and dies"],
    ["drowning", "peril", 40, "Thomas tries to drown Benjamin in a river"],
    ["dynamite", "loud", 60, "Thomas and the rabbits fight with dynamite and the burrow is blown up"],
  ]),
  "sing": film("Sing (2016 American film)", [
    ["bears", "scary", 66, "Gangster bears come after Mike and smash the prize chest"],
    ["flood", "peril", 72, "The squid tank shatters and the flooded theatre collapses"],
  ]),
  "sing-2": film("Sing 2", [
    ["threat", "scary", 40, "Jimmy Crystal threatens to kill Buster"],
    ["roof", "peril", 51, "Jimmy Crystal hangs Buster off the hotel roof"],
    ["catwalk", "peril", 78, "Jimmy Crystal drops Buster off a high catwalk during the show"],
  ]),
  "despicable-me": film("Despicable Me", [
    ["girls-taken", "separation", 55, "The girls are sent back to the orphanage"],
    ["kidnap", "scary", 64, "Vector kidnaps the girls"],
    ["rescue", "peril", 81, "The girls dangle in danger as the Moon grows back"],
  ]),
  "minions": film("Minions (film)", [
    ["dungeon", "scary", 48, "Scarlet Overkill locks the Minions in a dungeon to be tortured"],
    ["execution", "scary", 57, "Scarlet orders the Minions executed and villains chase them"],
    ["explosion", "loud", 81, "A huge explosion seems to kill Kevin"],
  ]),
  "the-secret-life-of-pets": film("The Secret Life of Pets", [
    ["alley-cats", "fighting", 8, "Alley cats attack Max and Duke"],
    ["viper", "scary", 25, "The Flushed Pets want Max and Duke bitten by a viper in the sewers"],
    ["fred-died", "sad", 57, "Duke learns his old owner has died"],
    ["snowball-attack", "fighting", 70, "Snowball tries to kill Max"],
    ["bridge", "peril", 75, "A bus chase on the bridge; the van with Duke falls into the river"],
  ]),
  "paw-patrol-the-movie": film("Paw Patrol: The Movie", [
    ["chase-past", "sad", 7, "Chase is upset about being abandoned in the city as a puppy"],
    ["train", "peril", 29, "A broken rollercoaster train leaves passengers dangling; Chase freezes in panic"],
    ["pound", "scary", 41, "Chase runs away and is locked in a dog pound"],
    ["storm", "peril", 60, "The weather machine breaks and unleashes a huge storm; Ryder is trapped in a falling tower"],
  ]),
  "paw-patrol-the-mighty-movie": film("Paw Patrol: The Mighty Movie", [
    ["meteor", "peril", 16, "A meteor smashes into Paw Patrol Tower"],
    ["plane", "peril", 42, "Victoria Vance steals Skye's crystal and leaves her trapped in a damaged plane"],
    ["skye-past", "sad", 51, "Skye's story of nearly freezing in a blizzard as a puppy"],
    ["captured", "scary", 59, "Vance gets superpowers and captures Skye"],
    ["meteors", "peril", 90, "Skye destroys falling meteors and is knocked unconscious"],
  ]),
  "kung-fu-panda": film("Kung Fu Panda (film)", [
    ["escape", "scary", 48, "Tai Lung breaks out of prison"],
    ["five-beaten", "fighting", 62, "Tai Lung beats the Furious Five"],
    ["shifu", "fighting", 86, "Tai Lung badly beats Shifu, then fights Po"],
  ]),
  "trolls": film("Trolls (film)", [
    ["eaten", "scary", 5, "The Bergens keep the Trolls caged so they can eat them"],
    ["chef-attack", "scary", 22, "Chef attacks the party and carries Trolls off"],
    ["pot", "scary", 69, "Chef puts the Trolls in a cooking pot to be eaten"],
    ["grey", "sad", 72, "Poppy and the Trolls lose hope and turn grey"],
  ]),
  "trolls-world-tour": film("Trolls World Tour", [
    ["techno-attack", "loud", 1, "Queen Barb's rockers destroy the Techno Trolls' party"],
    ["captured", "scary", 66, "Barb captures Poppy and Pop Village is destroyed"],
    ["zombies", "scary", 73, "Barb's power chord turns the Trolls into 'rock zombies'"],
  ]),
  "the-super-mario-bros-movie": film("The Super Mario Bros. Movie", [
    ["separated", "separation", 5, "Mario and Luigi are sucked into a pipe and separated"],
    ["luigi-dark", "scary", 9, "Luigi lost in the Dark Lands with Bowser's skeleton guards"],
    ["toad", "scary", 46, "Kamek tortures Toad with magic"],
    ["lava", "peril", 56, "Bowser plans to lower the prisoners, including Luigi, into lava"],
    ["brooklyn", "fighting", 75, "Bowser attacks Brooklyn and beats Mario up"],
  ]),
};
