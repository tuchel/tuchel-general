# How the species list was chosen

Source: GBIF occurrence records of birds (class Aves) within 12 km of Bernried (47.868 N, 11.293 E), 2000 to 2026. Re-run with `node scripts/local-species.mjs`; the table below is its output from December 2026.

**Full pages (103).** Species with 45 or more local records that are regular in at least one season. Two of the first 40 species sit below that line and keep their pages because they live here all year but are rarely reported: water rail (25 records) and tawny owl (21).

**Brief entries (89).** Wild species with at least 3 local records that are not regular enough for a full page: scarce winter visitors, passage migrants and vagrants. Months on the year wheel are the months with local records. Judgement calls:

- Brief despite 45 or more records: Caspian gull (60; hard to separate from yellow-legged gull), marsh warbler (56), common crane (46; flyover flocks) and common redstart (45; mostly passage).
- Left out as escapes: bar-headed goose, cackling goose, mandarin duck, and the single swan goose, black swan, Chilean flamingo, Atlantic canary and red junglefowl.
- Left out: greater spotted eagle. All 14 records come from one bird-tracking dataset in November 2017, most likely a single tagged bird passing through.
- Added below the threshold: European turtle dove (2 records), as the fifth dove.

Species with 1 or 2 records are not in the journal. Most are single sightings that would need a local review before being listed.

```
  1422 Corvus corone                    full  carrion-crow
  1319 Parus major                      full  great-tit
  1267 Turdus merula                    full  common-blackbird
  1214 Fringilla coelebs                full  common-chaffinch
  1116 Cyanistes caeruleus              full  blue-tit
   868 Anas platyrhynchos               full  mallard
   773 Podiceps cristatus               full  great-crested-grebe
   772 Sitta europaea                   full  eurasian-nuthatch
   739 Fulica atra                      full  eurasian-coot
   728 Passer domesticus                full  house-sparrow
   680 Gavia arctica                    full  black-throated-loon
   679 Erithacus rubecula               full  european-robin
   675 Phalacrocorax carbo              full  great-cormorant
   662 Sturnus vulgaris                 full  common-starling
   651 Dendrocopos major                full  great-spotted-woodpecker
   632 Chroicocephalus ridibundus       full  black-headed-gull
   616 Buteo buteo                      full  common-buzzard
   610 Aythya fuligula                  full  tufted-duck
   569 Bucephala clangula               full  common-goldeneye
   560 Chloris chloris                  full  european-greenfinch
   551 Cygnus olor                      full  mute-swan
   549 Phylloscopus collybita           full  common-chiffchaff
   509 Mergus merganser                 full  goosander
   507 Motacilla alba                   full  white-wagtail
   483 Aythya ferina                    full  common-pochard
   482 Passer montanus                  full  eurasian-tree-sparrow
   474 Pica pica                        full  eurasian-magpie
   450 Sylvia atricapilla               full  eurasian-blackcap
   437 Ardea cinerea                    full  grey-heron
   424 Columba palumbus                 full  common-wood-pigeon
   424 Larus michahellis                full  yellow-legged-gull
   423 Anser anser                      full  greylag-goose
   417 Carduelis carduelis              full  european-goldfinch
   413 Garrulus glandarius              full  eurasian-jay
   408 Troglodytes troglodytes          full  eurasian-wren
   399 Emberiza citrinella              full  yellowhammer
   382 Falco tinnunculus                full  common-kestrel
   377 Ardea alba                       full  great-egret
   369 Netta rufina                     full  red-crested-pochard
   365 Pyrrhula pyrrhula                full  eurasian-bullfinch
   355 Spinus spinus                    full  eurasian-siskin
   351 Milvus milvus                    full  red-kite
   336 Hirundo rustica                  full  barn-swallow
   312 Turdus pilaris                   full  fieldfare
   312 Phoenicurus ochruros             full  black-redstart
   308 Branta canadensis                full  canada-goose
   291 Periparus ater                   full  coal-tit
   287 Poecile palustris                full  marsh-tit
   260 Columba livia                    full  feral-pigeon
   242 Coloeus monedula                 full  western-jackdaw
   235 Fringilla montifringilla         full  brambling
   230 Turdus viscivorus                full  mistle-thrush
   221 Tachybaptus ruficollis           full  little-grebe
   221 Aegithalos caudatus              full  long-tailed-tit
   218 Certhia brachydactyla            full  short-toed-treecreeper
   217 Turdus philomelos                full  song-thrush
   212 Regulus regulus                  full  goldcrest
   201 Delichon urbicum                 full  common-house-martin
   188 Cuculus canorus                  full  common-cuckoo
   182 Podiceps nigricollis             full  black-necked-grebe
   179 Podiceps grisegena               full  red-necked-grebe
   174 Picus viridis                    full  green-woodpecker
   171 Lophophanes cristatus            full  european-crested-tit
   171 Apus apus                        full  common-swift
   156 Ciconia ciconia                  full  white-stork
   151 Corvus corax                     full  northern-raven
   148 Corvus frugilegus                full  rook
   144 Coccothraustes coccothraustes    full  hawfinch
   137 Larus canus                      full  common-gull
   132 Milvus migrans                   full  black-kite
   131 Alcedo atthis                    full  common-kingfisher
   127 Accipiter nisus                  full  eurasian-sparrowhawk
   114 Gavia immer                      full  great-northern-loon
   111 Melanitta fusca                  full  velvet-scoter
   110 Podiceps auritus                 full  slavonian-grebe
   107 Aythya marila                    full  greater-scaup
   106 Mareca strepera                  full  gadwall
   104 Alauda arvensis                  full  eurasian-skylark
    97 Poecile montanus                 full  willow-tit
    95 Phylloscopus trochilus           full  willow-warbler
    85 Motacilla cinerea                full  grey-wagtail
    81 Muscicapa striata                full  spotted-flycatcher
    80 Picus canus                      full  grey-headed-woodpecker
    80 Gavia stellata                   full  red-throated-loon
    79 Sylvia borin                     full  garden-warbler
    78 Saxicola rubicola                full  european-stonechat
    76 Emberiza schoeniclus             full  reed-bunting
    76 Cinclus cinclus                  full  white-throated-dipper
    76 Prunella modularis               full  dunnock
    72 Gallinula chloropus              full  common-moorhen
    71 Anthus pratensis                 full  meadow-pipit
    65 Sterna hirundo                   full  common-tern
    63 Dryocopus martius                full  black-woodpecker
    61 Columba oenas                    full  stock-dove
    61 Regulus ignicapilla              full  common-firecrest
    60 Larus cachinnans                 brief  caspian-gull
    59 Loxia curvirostra                full  red-crossbill
    56 Acrocephalus palustris           brief  marsh-warbler
    55 Streptopelia decaocto            full  eurasian-collared-dove
    55 Anas crecca                      full  eurasian-teal
    52 Certhia familiaris               full  eurasian-treecreeper
    48 Acrocephalus scirpaceus          full  reed-warbler
    48 Hydrocoloeus minutus             full  little-gull
    46 Grus grus                        brief  common-crane
    45 Phoenicurus phoenicurus          brief  common-redstart
    44 Serinus serinus                  brief  european-serin
    42 Linaria cannabina                brief  common-linnet
    41 Anthus spinoletta                brief  water-pipit
    40 Larus argentatus                 brief  european-herring-gull
    38 Vanellus vanellus                brief  northern-lapwing
    36 Oriolus oriolus                  brief  eurasian-golden-oriole
    36 Ficedula hypoleuca               brief  european-pied-flycatcher
    36 Hippolais icterina               brief  icterine-warbler
    36 Alopochen aegyptiaca             brief  egyptian-goose
    36 Mareca penelope                  brief  eurasian-wigeon
    33 Falco subbuteo                   brief  eurasian-hobby
    33 Tadorna ferruginea               brief  ruddy-shelduck
    30 Tadorna tadorna                  brief  common-shelduck
    28 Clangula hyemalis                brief  long-tailed-duck
    27 Circus aeruginosus               brief  western-marsh-harrier
    26 Lanius excubitor                 brief  great-grey-shrike
    25 Rallus aquaticus                 full  water-rail
    25 Lanius collurio                  brief  red-backed-shrike
    25 Spatula clypeata                 brief  northern-shoveler
    24 Turdus iliacus                   brief  redwing
    24 Saxicola rubetra                 brief  whinchat
    23 Lullula arborea                  brief  woodlark
    23 Motacilla flava                  brief  western-yellow-wagtail
    22 Chlidonias niger                 brief  black-tern
    21 Anthus trivialis                 brief  tree-pipit
    21 Anser albifrons                  brief  greater-white-fronted-goose
    21 Somateria mollissima             brief  common-eider
    21 Strix aluco                      full  tawny-owl
    20 Gallinago gallinago              brief  common-snipe
    19 Falco peregrinus                 brief  peregrine-falcon
    19 Nucifraga caryocatactes          brief  spotted-nutcracker
    18 Circus cyaneus                   brief  hen-harrier
    18 Mergellus albellus               brief  smew
    18 Oenanthe oenanthe                brief  northern-wheatear
    16 Larus fuscus                     brief  lesser-black-backed-gull
    16 Anthus cervinus                  brief  red-throated-pipit
    16 Spatula querquedula              brief  garganey
    15 Actitis hypoleucos               brief  common-sandpiper
    15 Ciconia nigra                    brief  black-stork
    15 Anser indicus                    -
    14 Aquila clanga                    -
    14 Acrocephalus schoenobaenus       brief  sedge-warbler
    14 Mergus serrator                  brief  red-breasted-merganser
    14 Glaucidium passerinum            brief  eurasian-pygmy-owl
    14 Ichthyaetus melanocephalus       brief  mediterranean-gull
    13 Numenius arquata                 brief  eurasian-curlew
    13 Riparia riparia                  brief  sand-martin
    13 Locustella naevia                brief  common-grasshopper-warbler
    13 Branta bernicla                  brief  brant-goose
    12 Pernis apivorus                  brief  european-honey-buzzard
    12 Pandion haliaetus                brief  osprey
    12 Phalaropus fulicarius            brief  grey-phalarope
    11 Coturnix coturnix                brief  common-quail
    11 Falco vespertinus                brief  red-footed-falcon
    11 Anas acuta                       brief  northern-pintail
    11 Melanitta nigra                  brief  common-scoter
    11 Falco columbarius                brief  merlin
    10 Accipiter gentilis               brief  northern-goshawk
    10 Botaurus stellaris               brief  eurasian-bittern
    10 Anthus campestris                brief  tawny-pipit
    10 Pastor roseus                    brief  rosy-starling
     9 Bombycilla garrulus              brief  bohemian-waxwing
     9 Sylvia communis                  brief  common-whitethroat
     9 Sylvia curruca                   brief  lesser-whitethroat
     9 Branta leucopsis                 brief  barnacle-goose
     9 Dryobates minor                  brief  lesser-spotted-woodpecker
     8 Haliaeetus albicilla             brief  white-tailed-eagle
     8 Remiz pendulinus                 brief  eurasian-penduline-tit
     8 Turdus torquatus                 brief  ring-ouzel
     8 Calidris pugnax                  brief  ruff
     7 Scolopax rusticola               brief  eurasian-woodcock
     7 Acrocephalus arundinaceus        brief  great-reed-warbler
     7 Asio otus                        brief  long-eared-owl
     7 Aythya nyroca                    brief  ferruginous-duck
     7 Acanthis flammea                 brief  redpoll
     6 Emberiza hortulana               brief  ortolan-bunting
     5 Gyps fulvus                      brief  griffon-vulture
     5 Buteo lagopus                    brief  rough-legged-buzzard
     5 Calidris alpina                  brief  dunlin
     5 Aix galericulata                 -
     5 Branta hutchinsii                -
     4 Pluvialis apricaria              brief  european-golden-plover
     4 Chlidonias hybrida               brief  whiskered-tern
     4 Hydroprogne caspia               brief  caspian-tern
     4 Tringa glareola                  brief  wood-sandpiper
     4 Tringa ochropus                  brief  green-sandpiper
     3 Egretta garzetta                 brief  little-egret
     3 Tringa nebularia                 brief  common-greenshank
     3 Upupa epops                      brief  eurasian-hoopoe
     3 Aegolius funereus                brief  boreal-owl
     2 Anser anser x indicus            -
     2 Charadrius morinellus            -
     2 Circus pygargus                  -
     2 Geronticus eremita               -
     2 Nycticorax nycticorax            -
     2 Rissa tridactyla                 -
     2 Stercorarius parasiticus         -
     2 Tringa erythropus                -
     2 Lymnocryptes minimus             -
     2 Locustella luscinioides          -
     2 Streptopelia turtur              brief  european-turtle-dove
     2 Asio flammeus                    -
     2 Cygnus cygnus                    -
     2 Anser serrirostris               -
     2 Dendrocoptes medius              -
     2 Phasianus colchicus              -
     1 Microcarbo pygmaeus              -
     1 Anser anser x Branta canadensis  -
     1 Mareca strepera x Anas platyrhynchos -
     1 Tachymarptis melba               -
     1 Dendrocopos leucotos             -
     1 Aquila chrysaetos                -
     1 Platalea leucorodia              -
     1 Ardea purpurea                   -
     1 Phoenicopterus chilensis         -
     1 Chlidonias leucopterus           -
     1 Arenaria interpres               -
     1 Numenius phaeopus                -
     1 Pyrrhocorax graculus             -
     1 Saxicola torquatus               -
     1 Luscinia luscinia                -
     1 Ficedula parva                   -
     1 Serinus canaria                  -
     1 Carpodacus erythrinus            -
     1 Anser cygnoides                  -
     1 Cygnus atratus                   -
     1 Sterna paradisaea                -
     1 Phalaropus lobatus               -
     1 Emberiza calandra                -
     1 Jynx torquilla                   -
     1 Caprimulgus europaeus            -
     1 Phylloscopus sibillatrix         -
     1 Gallus gallus                    -

238 species with at least 1 record(s); 192 in the journal.
```
