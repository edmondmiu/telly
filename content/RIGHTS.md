# telly: rights

Not legal advice. This is the working basis for what is allowed on the dial. When in doubt, a title is left out. Takedown route: dunwannagrowup@protonmail.com.

## The Crown copyright rule (verified, and it is NOT "50 years from publication" for films)

CDPA 1988 s.163(3) (https://www.legislation.gov.uk/ukpga/1988/48/section/163):

> "Crown copyright in a literary, dramatic, musical or artistic work continues to subsist— (a) until the end of the period of 125 years from the end of the calendar year in which the work was made, or (b) if the work is published commercially before the end of the period of 75 years from the end of the calendar year in which it was made, until the end of the period of 50 years from the end of the calendar year in which it was first so published."

That sub-section only covers literary, dramatic, musical and artistic works. The National Archives' own duration flowchart is titled "Duration of Crown copyright for literary, dramatic and artistic works" (https://www.nationalarchives.gov.uk/documents/information-management/crown-copyright-flowchart.pdf) and gives 50 years after publication or 125 years after creation. Films are not in s.163(3); s.163(5) says "Except as mentioned above ... the provisions of this Part apply in relation to Crown copyright as to other copyright". So a Crown film gets the ordinary film term, s.13B(2) (https://www.legislation.gov.uk/ukpga/1988/48/section/13B):

> "Copyright expires at the end of the period of 70 years from the end of the calendar year in which the death occurs of the last to die of the following persons— (a) the principal director, (b) the author of the screenplay, (c) the author of the dialogue, or (d) the composer of music specially created for and used in the film"

with fallbacks in s.13B(3) (only some identities known: use the last known death) and s.13B(4) (no identity known: 70 years from making, or from first release if made available). Consequence: "Crown film older than 50 years" is not a safe test. Films by directors who died after 1955 (Watt, Wright, Jennings's collaborators, Halas, Krish and so on) are still in copyright. I have not examined the 1989 and 1996 transitional provisions (CDPA Sch.1, SI 1995/3297); treat pre-1989 films as an open point for a lawyer.

The Archive's own TNA collection says "These films are protected by Crown Copyright in the United Kingdom" (https://archive.org/details/british_gov_public_films, uploaded by The National Archives, 1945-1952 films). It does not say Open Government Licence.

## Open Government Licence

The National Archives site says "All content is available under the Open Government Licence v3.0, except where otherwise stated" (https://www.nationalarchives.gov.uk/information-management/re-using-public-sector-information/copyright-and-re-use/crown-copyright/ and its UK Government Licensing Framework pages) and that the OGL is the default licence for most Crown copyright. I found NO statement that applies the OGL to the COI films themselves, and the COI film archive is held by the BFI (INF 34). No item here uses basis `ogl`.

## Basis codes

- `crown-expired`: made for the Crown (MOI, COI, Crown Film Unit, Colonial Film Unit) and the s.13B term has run out.
- `ogl`: none used.

## Tiers

- **Tier A**: principal director identified as Richard Massingham (died 1 April 1953, https://en.wikipedia.org/wiki/Richard_Massingham), so the s.13B(2) term ended 31 Dec 2023, provided no separate screenwriter or composer outlived 1955. That proviso is NOT verified.
- **Tier B, now merged into `content/curated.json` (site owner decision, 10 Dec 2026)**: the Archive metadata names no director, writer or composer. Basis is the s.13B(3)/(4) fallback, INFERRED, not verified. These are accepted risk, not clearance.

## Inclusion rules

UK government-made (MOI, COI, Crown/Colonial Film Unit) films 1939-1955 only; year and producer taken from the Archive item description; H.264 mp4 confirmed by ffprobe; no director, writer or composer known to have died after 1955; no adverts for products, music videos, TV rips, BFI/British Pathe/BBC/ITV material, compilations of unclear origin, or graphic content. The Archive's licenseurl field is ignored.

## Channel line-up (final order)

1 PUBLIC INFORMATION, 2 WARTIME, 3 CROWN FILM (rights basis `crown-expired`, tiers above); 4 VINTAGE TELLY and 5 AFTER SCHOOL (rights basis `takedown`, see below). Ad breaks from `content/adbreaks.json` are inserted into channels 1-4 only (rights basis `takedown`).

## Channels 4 and 5 and the ad pool: copyrighted recordings shown under a takedown policy

VINTAGE TELLY (UK television presentation 1970s-1990s: idents, production slates, closedowns, start-ups, continuity, trailers and advert breaks), AFTER SCHOOL (UK children's programmes, children's presentation links and idents, and children's public information films) and the advert pool are **copyright recordings**. They are off-air or VHS recordings uploaded to the Internet Archive by members of the public. The copyright belongs to the original broadcasters, producers, advertisers and other rights holders (BBC, the ITV companies, Channel 4, the Central Office of Information and others). There is no licence and no claim that any of it is out of copyright or public domain. The site owner has decided to show these recordings anyway, relying on the Internet Archive hosting them and on a prompt takedown process: any title or ad is removed from the schedule on request to dunwannagrowup@protonmail.com, and removal from the Archive itself goes through https://help.archive.org. Each item's `rights_evidence` records the uploader's collection, the original broadcaster and the date. Nothing is hosted by telly; files play from archive.org.

Selection rules for these: UK material only, 1970s-1990s, H.264 mp4 under 300 MB confirmed by ffprobe, mostly short clips. Left out: full programmes on VINTAGE TELLY, news bulletins, anything about real tragedies, sexual or violent content, gambling, political broadcasts, tobacco and alcohol adverts, Australian, US and other non-UK recordings, YouTube mirror uploads, and (AFTER SCHOOL) anything scary or that a modern parent would object to (for example the Lonely Water film). AFTER SCHOOL never shows ad breaks. AFTER SCHOOL's Charley Says, Green Cross Code, Joe and Petunia, Clunk Click and Play Safe items are COI/Crown works from the 1970s-90s whose Crown copyright has NOT expired; they are on the takedown basis, not `crown-expired`.

Uncertainties: broadcaster names for a few AFTER SCHOOL items (Jamie and the Magic Torch, Hector's House, Bertha) are not verified and are marked as such in the producer field. Ads were screened by title only (no tobacco, alcohol or gambling titles included); adverts were not watched frame by frame.

## Items (channels 1-3, `crown-expired`)

| Channel | Tier | Title | Year | Producer | Basis | Runtime | Archive |
|---|---|---|---|---|---|---|---|
| 1 PUBLIC INFORMATION | A | Pedal Cyclists | 1947 | Public Relationship Films for the Central Office of Information | crown-expired | 1.9 min | [PedalCyclists](https://archive.org/details/PedalCyclists) |
| 1 PUBLIC INFORMATION | A | Introducing the New Worker | 1951 | Public Relationship Films for the Central Office of Information | crown-expired | 14.0 min | [IntroducingTheNewWorker](https://archive.org/details/IntroducingTheNewWorker) |
| 1 PUBLIC INFORMATION | A | Pool of Contentment | 1946 | Public Relationship Films for the Central Office of Information | crown-expired | 17.3 min | [pool-of-contentment](https://archive.org/details/pool-of-contentment) |
| 1 PUBLIC INFORMATION | B | Help Yourself | 1950 | Public Relationship Films for the Central Office of Information | crown-expired | 11.7 min | [HelpYourself_201904](https://archive.org/details/HelpYourself_201904) |
| 1 PUBLIC INFORMATION | B | Another Case of Poisoning | 1949 | Public Relationship Films for the Central Office of Information | crown-expired | 13.8 min | [AnotherCaseOfPoisoning](https://archive.org/details/AnotherCaseOfPoisoning) |
| 1 PUBLIC INFORMATION | B | Every Five Minutes | 1951 | Basic Films for the Central Office of Information | crown-expired | 6.9 min | [EveryFiveMinutes](https://archive.org/details/EveryFiveMinutes) |
| 1 PUBLIC INFORMATION | B | Woodenhead | 1949 | Central Office of Information | crown-expired | 1.6 min | [Woodenhead](https://archive.org/details/Woodenhead) |
| 1 PUBLIC INFORMATION | B | Worth the Risk? | 1948 | Crown Film Unit for the Central Office of Information | crown-expired | 9.1 min | [WorthTheRisk](https://archive.org/details/WorthTheRisk) |
| 1 PUBLIC INFORMATION | B | Mr. Jones Takes the Air | 1946 | Crown Film Unit for the Central Office of Information | crown-expired | 9.6 min | [Mr.JonesTakesTheAir](https://archive.org/details/Mr.JonesTakesTheAir) |
| 1 PUBLIC INFORMATION | B | Your Children's Sleep | 1948 | Realist Film Unit for the Central Office of Information | crown-expired | 21.6 min | [YourChildrensSleep](https://archive.org/details/YourChildrensSleep) |
| 1 PUBLIC INFORMATION | B | Your Children's Meals | 1947 | Realist Film Unit for the Central Office of Information | crown-expired | 12.3 min | [YourChildrensMeals](https://archive.org/details/YourChildrensMeals) |
| 1 PUBLIC INFORMATION | B | Your Children and You | 1946 | Realist Film Unit for the Central Office of Information | crown-expired | 27.4 min | [YourChildrenAndYou](https://archive.org/details/YourChildrenAndYou) |
| 1 PUBLIC INFORMATION | B | A Warning to Travellers (Five Pounds in Notes) | 1948 | Public Relationship Films for HM Treasury via the Central Office of Information (via The National Archives) | crown-expired | 1.1 min | [a_warning_to_travellers_TNA](https://archive.org/details/a_warning_to_travellers_TNA) |
| 1 PUBLIC INFORMATION | B | Handkerchief Drill | 1949 | Central Office of Information | crown-expired | 1.0 min | [HandkerchiefDrill](https://archive.org/details/HandkerchiefDrill) |
| 1 PUBLIC INFORMATION | B | Designing Women | 1948 | Merlin Films for the Central Office of Information | crown-expired | 22.4 min | [DesigningWomen](https://archive.org/details/DesigningWomen) |
| 1 PUBLIC INFORMATION | B | Out of the Groove | 1950 | Film Partnership for the Central Office of Information | crown-expired | 9.7 min | [OutOfTheGroove](https://archive.org/details/OutOfTheGroove) |
| 2 WARTIME | A | The Five Inch Bather | 1942 | Ministry of Information | crown-expired | 1.3 min | [FiveInchBather](https://archive.org/details/FiveInchBather) |
| 2 WARTIME | A | Post Early for Christmas | 1943 | Ministry of Information | crown-expired | 1.4 min | [PostEarlyForChristmas](https://archive.org/details/PostEarlyForChristmas) |
| 2 WARTIME | A | In Which We Live (The Story of a Suit) | 1943 | Public Relationship Films for the Ministry of Information | crown-expired | 12.3 min | [InWhichWeLiveBeingTheStoryOfASuitToldByItself](https://archive.org/details/InWhichWeLiveBeingTheStoryOfASuitToldByItself) |
| 2 WARTIME | A | Coughs and Sneezes | 1945 | Public Relationship Films for the Ministry of Information (via The National Archives) | crown-expired | 1.4 min | [coughs_and_sneezes_TNA](https://archive.org/details/coughs_and_sneezes_TNA) |
| 2 WARTIME | B | Rush Hour | 1941 | Ministry of Information | crown-expired | 5.9 min | [RushHour_201905](https://archive.org/details/RushHour_201905) |
| 2 WARTIME | B | A-Tish-Oo! | 1941 | Verity Films for the Ministry of Information | crown-expired | 5.9 min | [ATishOo](https://archive.org/details/ATishOo) |
| 2 WARTIME | B | Sabotage! | 1942 | Ministry of Information | crown-expired | 1.3 min | [Sabotage_20190324](https://archive.org/details/Sabotage_20190324) |
| 2 WARTIME | B | When the Pie Was Opened | 1941 | Realist Film Unit for the Ministry of Information | crown-expired | 7.8 min | [WhenThePieWasOpened](https://archive.org/details/WhenThePieWasOpened) |
| 2 WARTIME | B | Salvage with a Smile | 1940 | Ealing Studios for the Ministry of Information | crown-expired | 6.1 min | [SalvageWithASmile](https://archive.org/details/SalvageWithASmile) |
| 2 WARTIME | B | Little Annie's Rag Book | 1942 | Ministry of Information | crown-expired | 1.3 min | [LittleAnniesRagBook](https://archive.org/details/LittleAnniesRagBook) |
| 2 WARTIME | B | Dustbin Parade | 1942 | Realist Film Unit for the Ministry of Information | crown-expired | 5.3 min | [DustbinParade](https://archive.org/details/DustbinParade) |
| 2 WARTIME | B | Two Cooks and a Cabbage | 1941 | A&D Productions for the Ministry of Information | crown-expired | 5.9 min | [TwoCooksAndACabbage](https://archive.org/details/TwoCooksAndACabbage) |
| 2 WARTIME | B | Cookery Hints: Oatmeal Porridge | 1940 | Verity Films for the Ministry of Information | crown-expired | 5.7 min | [CookeryHintsOatmealPorridge](https://archive.org/details/CookeryHintsOatmealPorridge) |
| 2 WARTIME | B | Bampton Shows the Way | 1941 | Realist Film Unit for the Ministry of Information | crown-expired | 5.3 min | [BamptonShowsTheWay](https://archive.org/details/BamptonShowsTheWay) |
| 2 WARTIME | B | ABCD of Health | 1942 | Spectator Productions for the Ministry of Information | crown-expired | 8.4 min | [ABCDOfHealth](https://archive.org/details/ABCDOfHealth) |
| 2 WARTIME | B | Adeste Fideles | 1941 | Strand Films for the Ministry of Information | crown-expired | 12.9 min | [AdesteFideles_201904](https://archive.org/details/AdesteFideles_201904) |
| 2 WARTIME | B | C.E.M.A. | 1942 | Strand Film Company for the Ministry of Information | crown-expired | 16.8 min | [C.E.M.A.](https://archive.org/details/C.E.M.A.) |
| 2 WARTIME | B | Fenlands | 1945 | Greenpark Productions for the Ministry of Information | crown-expired | 17.5 min | [Fenlands](https://archive.org/details/Fenlands) |
| 2 WARTIME | B | Crofters | 1944 | Greenpark Productions for the Ministry of Information | crown-expired | 22.3 min | [Crofters](https://archive.org/details/Crofters) |
| 2 WARTIME | B | Cornish Valley | 1944 | Greenpark Productions for the Ministry of Information | crown-expired | 16.0 min | [CornishValley](https://archive.org/details/CornishValley) |
| 3 CROWN FILM | B | Berlin Airlift | 1949 | British Control Commission for Germany / Central Office of Information for the Air Ministry (via The National Archives) | crown-expired | 10.2 min | [berlin_airlift_TNA](https://archive.org/details/berlin_airlift_TNA) |
| 3 CROWN FILM | B | Wonder Jet | 1950 | Crown Film Unit for the Central Office of Information (via The National Archives) | crown-expired | 19.2 min | [wonder_jet_TNA](https://archive.org/details/wonder_jet_TNA) |
| 3 CROWN FILM | B | Wing to Wing | 1951 | Crown Film Unit for the Central Office of Information (via The National Archives) | crown-expired | 10.1 min | [wing_to_wing_TNA](https://archive.org/details/wing_to_wing_TNA) |
| 3 CROWN FILM | B | Pop Goes the Weasel | 1948 | Crown Film Unit for the Central Office of Information (via The National Archives) | crown-expired | 9.7 min | [pop_goes_the_weasel_TNA](https://archive.org/details/pop_goes_the_weasel_TNA) |
| 3 CROWN FILM | B | Into the Blue | 1950 | Crown Film Unit for the Central Office of Information (via The National Archives) | crown-expired | 10.4 min | [into_the_blue_TNA](https://archive.org/details/into_the_blue_TNA) |
| 3 CROWN FILM | B | London Airport | 1949 | Crown Film Unit for the Central Office of Information (via The National Archives) | crown-expired | 9.5 min | [london_airport_TNA](https://archive.org/details/london_airport_TNA) |
| 3 CROWN FILM | B | Journey by a London Bus | 1950 | Colonial Film Unit for the Colonial Office (via The National Archives) | crown-expired | 8.1 min | [journey_by_a_london_bus_TNA](https://archive.org/details/journey_by_a_london_bus_TNA) |
| 3 CROWN FILM | B | Eagles of the Fleet | 1950 | Crown Film Unit for the Central Office of Information | crown-expired | 9.6 min | [EaglesOfTheFleet](https://archive.org/details/EaglesOfTheFleet) |
| 3 CROWN FILM | B | A Family Affair | 1950 | Crown Film Unit for the Central Office of Information | crown-expired | 16.0 min | [AFamilyAffair_201903](https://archive.org/details/AFamilyAffair_201903) |
| 3 CROWN FILM | B | Local Newspaper | 1952 | Crown Film Unit for the Central Office of Information | crown-expired | 16.2 min | [local-newspaper](https://archive.org/details/local-newspaper) |
| 3 CROWN FILM | B | Youth Club | 1954 | Verity Films for the Central Office of Information | crown-expired | 16.7 min | [YouthClub](https://archive.org/details/YouthClub) |
| 3 CROWN FILM | B | Victory Parade | 1946 | Colonial Film Unit for the Central Office of Information | crown-expired | 20.3 min | [VictoryParade_201904](https://archive.org/details/VictoryParade_201904) |
| 3 CROWN FILM | B | The Three A's | 1947 | Central Office of Information | crown-expired | 18.3 min | [TheThreeAs_201903](https://archive.org/details/TheThreeAs_201903) |
| 3 CROWN FILM | B | North East Corner | 1946 | Greenpark Productions for the Central Office of Information | crown-expired | 21.6 min | [NorthEastCorner](https://archive.org/details/NorthEastCorner) |
| 3 CROWN FILM | B | Downlands | 1947 | Greenpark Productions for the Central Office of Information | crown-expired | 15.8 min | [Downlands](https://archive.org/details/Downlands) |

Every item for channels 4 and 5, and every ad, is listed with its Archive URL, producer and evidence in `content/curated.json` and `content/adbreaks.json` (field `rights_evidence`).

## Excluded candidates

- Night Mail (1936), Song of Ceylon (1934): Watt, Wright (d.1987), Britten and Auden contributions; still in copyright.
- Target for Tonight (1941): Harry Watt (d.1987).
- Listen to Britain (1942): co-director Stewart McAllister (d.1962) gives term to 2032; Diary for Timothy (1945) and Family Portrait (1950): specially composed scores (Addinsell d.1977, Gordon Jacob d.1984).
- The True Glory (1945): Carol Reed (d.1976), Garson Kanin (d.1999); US co-production.
- TNA collection items with named directors who died after 1955 or with unknown death dates: Your Very Good Health, New Town, Modern Guide to Health, Charley's March of Time, Charley Junior's School Days (Halas & Batchelor, Halas d.1995); Don't Spread Germs (John Krish, d.2016); Festival in London (Philip Leacock, d.1990); Brief City (Jacques Brunius d.1967); Pedestrian Crossing, What a Life! and 30 Miles An Hour (Michael Law, death unknown); Men of the World (Roland Clarke, unknown); Shown by Request (Colin Dean, unknown); Read Any Good Meters Lately (John Waterhouse, unknown).
- Musical Poster No. 1 (Len Lye, d.1980); The Grassy Shires (Ralph Keene named, death unknown); Children Growing Up With Other People (Margaret Thomson named); Children of the City, The Undefeated, The Dim Little Island, Probation Officer, 24 Square Miles (director status unclear, or very long and poor quality).
- Compilation uploads (uk_wwii_public_info_films_one/two/three, "Collection" items): unclear origin.
- YouTube mirrors (A Defeated People, Pelican Crossings clip) and community re-uploads of 1960s-80s Charley Says, Green Cross Code, Clunk Click and similar PIFs (classic_tv_commercials_emperor collection): 1960s-80s COI films are well inside copyright and the uploads are TV rips with adverts.
- Apaches (1977), The Finishing Line (1977), The Waking Point (1951 CFU, uploaded as "British Film Unit", BFI-sourced), Protect and Survive items: post-1975 or unclear rights; Apaches and Finishing Line are also distressing.
- War Pictorial News 95/104, True Story of Lili Marlene: wartime newsreel combat footage (possible graphic content) and unclear makers.
- Dli.MoI.* items: Indian Films Division, not UK.
- Wellcome Collection "Playing with fire" (1947): Wellcome-held, unclear maker.
