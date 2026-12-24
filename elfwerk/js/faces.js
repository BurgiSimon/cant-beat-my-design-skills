// The small pictures of the page: eleven people, eleven fountains and what else belongs to the house. Every picture is written as
// rows of characters, one character a pixel, a space where the wall shows through. drawPictures() puts them into the page as SVG.

import { trace } from "./icons.js";
import { SCENES } from "./scenes.js";

const PAINT = {
  "1": "#fff0cf", "2": "#f5d19c", "3": "#db9d7a", "4": "#9b6761", "5": "#a5642f", "6": "#6e3a2c", "7": "#ee9c7c", "8": "#c98a63", // skin
  j: "#2f4a58", k: "#16303d", K: "#081a24", n: "#8a3a34", N: "#532634", m: "#c2553a", q: "#ec8a5c", g: "#e89b1d", u: "#b06a1c", y: "#ffd140", Y: "#fff0a0", // hair and dark cloth
  w: "#fffdf0", t: "#ece7d2", s: "#c4c0b0", S: "#8a8f8d", z: "#6d6a78", // white, stone, metal
  r: "#d8343a", R: "#a51432", v: "#5d1030", x: "#c4443a", a: "#3d9995", A: "#196a72", e: "#7fcdb0", E: "#3d9987", l: "#8ea641", L: "#4e7b3d", b: "#5a8fc8", B: "#2c5a94", c: "#1f4a50", // cloth and paint
  h: "#8c6040", H: "#a97a4e", d: "#6b4630", D: "#4a2e2a", // wood
  o: "#6d92c4", O: "#c6e8f0", p: "#a9a8b6", P: "#8087a6", i: "#0b2438", // sky, glass, paving, ink
};

/* Our eleven, 36 x 42, each with the thing they are known for. */
const FACES = {
  sabine: `




                 ss
              ssssssss
             ttssssssss
            tssssssssssS
           tsssssssssssSS
         ssssssssssssssSSSS
         stssssssss22233SSS
         sssssssss222233SSS
         ssssssss2222233SSS
         tss222222222233SSS
         tss222222222233SSS
         sssKKKKK22KKKKKSSS
         ssKK222K22K223KKSS
         sssK2K2KKKK2K3KSSS
         s32K2K2K23K2K3K33S
         ss2K222K23K223K3SS
         ss2KKKKK33KKKKK3SS
         ss27222222222333SS
         ss22232222232333SS
         sss222RRRRR2233SSS
          sss2222222223SSS
          ssss22222222sSSS
               333333
               333333
               333333
           rrrr222233RRRR
         rrrrtr22223srRRRRR
       rrrrrrtt2222ssrrwwwwwwws
     rrrrrrrrttt2rsssrrwkkkkkws
   rrrrrrrrrrrtttrssrrrwwwwwwwsRR
   rrrrrrrrrrrrttrsrrrrwkkkkwwsRR
   rrrrrrrrrrrrrtrrrrrrwwwwwwwsRR
   rrrrrrrrrrrrrrrrrr22wkkkkkwsRR
   rrrrrrrrrrrrrrrrrr22wwwwwwwsRR
   rrrrrrrrrrrrrrrrrr22wkkwrrwsRR
   rrrrrrrrrrrrrrrrrrrrwwwwrRwsRR
   rrrrrrrrrrrrrrrrrrrrwwwwwwwsRR
   rrrrrrrrrrrrrrrrrrrrssssssssRR`,
  marco: `



                kkkkk
               kjjkkkk
              kjkkkkkkk
              kkkkkkkkkk
             kkkkkkkkkkkK
            kkkkkkkkkkkkKK
           kkkkk222222kkKKK
           kkkkk222222kkKKK
           kk222222222233KK
           kk222222222233KK
          kkk222222222233KKK
          kkk222222222233KKK
           kk2kkk2222kkk3KK
           kk222222222233KK
           2222K222222K3333
           3222K222322K3333
            22222223222333
            kk7222332227KK
            kk2222222223KK
            kk2kkkkkkkk3KK
             k222RRRR223K
             kkkkk33kkKKK
              kkkkkkkkKK
                kkkkkk
                333333
              aA333333AA
            aaaa222233AAAA
          aaaaaAA2223AAAAAAA
        aaaaaaaaAAAAAAAAAAAAAA
    uuuuuaaaaaaawaaaawaaAAAAAAAA
   u2222guaaaaaawaaaawaaaAAAAAAAAA
   u23322uaaaaaawaaaawaaaAAAAAAAAA
   u2222guaaaaaasaaaasaaaAAAAAAAAA
    uuuuuaaaaaaaaaaaaaaaaAAAAAAAAA
  uuuuauuuuaaaaaaaaaaaaaaAAAAAAAAA
 u222guu222gaaaaaaaaaaaaaAAAAAAAAA
 u2322uu2322aaaaaaaaaaaaaAAAAAAAAA
 u222guu222gaaaaaaaaaaaaaAAAAAAAAA
  uuuuauuuuaaaaaaaaaaaaaaAAAAAAAAA`,
  lea: `
                ggg
               yyggg
              ygggggu   r
             gyggggguyys
             gggggyyyu
              gyyyggu
            yyyggggggg
         K1yygggggggggu
          gygggggggggguu
          ggg22222222guu
         gygg22222222guuu
         gg222222222233uu
         gg222222222233uu
         gg222222222233uu
          22222222222333
          22uuu2222uuu33
         2222222222223333
         2222K222222K3333
         3222K222322K3333
         y22222223222333y
          27722233222733
          27222222222333
          22232222232333
           222RRRRR2233
            2222222223
             22222222
              333333
             jjjjkkkk
             jjjjjkkk
          jjjjjjjjkkkkkk
        jjjjjjjjjjkkkkkkkk
   u  jjjjjjjj222233jjkkkkkk
   yujjrjjjjjjjjjjjjjjkkkkkkkk
  1yyjyyjjjjjjjjjjjjjjjkkkkkkkkk
  jyyjygjjjjjjjjjjjjjjjkkkkkkkkk
  jyyaygjjjjjjjjjjjjjjjkkkkkkkkk
  eeeeeeEjjjjjjjjjjjjjjkkkkkkkkk
  eeeeeeEjjjjjjjjjjjjjjkkkkkkkkk
  eeeeeeEjjjjjjjjjjjjjjkkkkkkkkk
  eeeeeeEjjjjjjjjjjjjjjkkkkkkkkk
  jeeeeEjjjjjjjjjjjjjjjkkkkkkkkk
  jeeeeEjjjjjjjjjjjjjjjkkkkkkkkk`,
  jonas: `



                  n
               nmnnnnn
             mnnnnnmn n
           mnnnnnnnnnnnNN
           nnnnmnnnnnnnNN
          mnmnnnnnnnnnnNNN
          nnnnnnnnnnnnnNNNN
         nnn2n2nn2n22n33NNNN
         nnn2n2nn2n22n33NNN
        nnnn222222222233NNN
        nnnn222222222233NNNN
        nnnn222222222233NNNN
       nnnnnKKKKK22KKKKKNNN N
         nnKK222K22K223KKNNN
         nnnK2K2KKKK2K3KNNNN
          nnK2K2K23K2K3KNNN
          nnK222K23K223KNN
           2KKKKK33KKKKK3
           27222222222333
           22232222232333
            222444442233
             2222222223
              22222222
               333333
               333333
               333333
           yyyy222233gggg
         yyyyww2222ssyggggg
       yyyyyyywwwwssgyygggggg
     yyyyyyyyyywwwsggyyggggnnnn
   yyyyyyyyyyyyywwgggyyyggnmmmmng
   yyyyyyyyyyyyyuugggyyygnmqqqmmn  s
   yyyyyyyyyyyyyyuuyyyyygnmqnnqmn s
   yyyyyyyyyyyyyywuyyyyygnmqmnqmn tt
   yyyyyyyyyyyyyyuuyyyyygnnmmqmnn2tt
   yyyyyyyyyyyyyyuuyyyyyttttttttttt
   yyyyyyyyyyyyyywuyyyySSSSSSSSSSSS
   yyyyyyyyyyyyyyuuyyyyyggggggggg
   yyyyyyyyyyyyyyyyyyyyyggggggggg`,
  nadia: `




                 kkkk
               jkkkkkkk
             kjkkkkkkkkkK
            kjkkkkkkkkkkKK
            kkkkkkkkkkkkKK
          kkjkkkkk3333kkKKKK
          kkkkkkkk3333kkKKKK
         kkkkk3333333334KKKKK
         kkkkk3333333334KKKKK
         kkkkk3333333334KKKKK
         kjkk333333333344KKKK
         kjkk3KKK3333KKK4KKKK
          jkk333333333344KKK
          kkk33K333333K44KKK
          kkk33K333433K44KKK
          kkk333333433344KKK
          kyk883334433384KyK
          ky38333333333444yK
         kkk33343333343444KKK
         kkkk333RRRRR3344KKKK
         kkkkk3333333334KKKKK
         kkkkkk33333333kKKKKK
          kkkkKK444444KKKKKK
          kkkkKK444444KKKKKK
         kkkkkKK444444KKKKKKK
         kkkkkKK333344KKKKKKK
         kkkeee333344EEEEEKKK
 KKKKKKKKKkkeeeE3334EEeEEEKKK
 KwwrrwwyKkkeeeeEEEEEeeeEEKKKE
 KwwrrwwyKkkwewewewewewetEKKKEtE
 KaawweewKkkeeeeeeeeeeeeeEKKKEEEEE
 KaawweewKewewewewewewewetEtEtEtEt
 KyywwrrwKeeeeeeeeeeeeeeeEEEEEEEEE
 KyywwrrwKeeeeeeeeeeeeeeeEEEEEEEEE
 KKKKKKKKKeeeeeeeeeeeeeeeEEEEEEEEE
  33ewewewewewewewewewewetEtEtEtEt
  33eeeeeeeeeeeeeeeeeeeeeEEEEEEEEE
    wewewewewewewewewewewEtEtEtEtE`,
  reto: `








             11222222
            2112222223
           222222222233
          22222222222333
          22222222222333
        ttt222222222233sss
        ttt222222222233sss
        ttttttt2222tttssss
        tttt22222222233sss
         tt22K222222K33ss
         tt22K222322K33ss
          22222223222333
         ttt7222332227sss
          tt22ttss2223ss
          tt2tttttttt3ss
          tt222RRRR223ss
           tttttttttsss
           tttttttttsss
            ttttttttss      ssss
              tttttt       tssssS
              333333       tssssS
          RRRRRRvvvvvvvv   SSSSSS
        RRRRRRRRRvvvRvvvvv rrrrRR
      RRRRRRRRRRvvv3RRvvvvvrwrrRR
    RRRRRRRRRRRRRRRRRRvvvvvrwrrRR
  RRRRRRRRRRRRRRRRRRRRRvvvvrwrrRR
  RRRRRRRRRRRRRRRRRRRRRvvvvrrrrRR
  RRRRRRRRRRRRRRRRRRRRRvv33wwwwss
  RRRRRRRRRRRRRRRRRRRRRvv33rrrrRR
  RRRRRRRRRRRRRRRRRRRRRvv33rrrrRR
  RRRRRRRRRRRRRRRRRRRRRvvvvrrrrRR
  RRRRRRRRRRRRRRRRRRRRRvvvvrrrrRR
  RRRRRRRRRRRRRRRRRRRRRvvvvSSSSSS
  RRRRRRRRRRRRRRRRRRRRRvvvvtssssS`,
  chiara: `

  wwwwwwww
wwwwwwwwwww
wkkwwwkkwww
wwwkwwwwkww
wwkwwwwkwww   nmnnnnnn
wwwwwwwwwww  mmnnnnnnnn
wwkwwwwkwww mnnnnnnnnnnN
 wwwwwwwww nnnnnnnnnnnnNN
     www  nm 222222nnnnNNN
       ww nn2222222nnnnNNNnnNN
        w nn2222222nnnnNNNrnNN
          nn222222222233NNrnN
         nnn222222222233NNNnN
         nnn222222222233NNNnN
           2rrrrr22rrrrr3nnnN
          2rr222r22r223rr3nnN
          22r2K2rrrr2K3r33nnN
          32r2K2r23r2K3r33nnN
           2r222r23r223r3nnnN
           2rrrrr33rrrrr3nnnN
           27222222222333nnnNN
           22232222232333 nnNN
            222RRRRR2233  nnNN
             2222222223   nnNNN
              22222222    nnNNN
               333333     nnNNN
               333333      nNN
               333333      nNN
           tttw222223wsss   N
         ttttwww222wwSsssss
       ttttttwwww2wwwStssssss
     tttttttttwwwtwwSttssssssss
   tttttttttttttwsStttttsssssssss
   ttttttttttttttsStttttsssssssss
   tttttttttttttttttttttsssssssss
   tttttttttttttttStttttsssssssss
   tttttttttttttttStttttsssssssss
   tttttttttttttttttttttsssssssss
   tttttttttttttttStttttsssssssss
   tttttttttttttttStttttsssssssss
   tttttttttttttttttttttsssssssss`,
  luca: `


                 kkkkk
               kkjjkkkkk
             kkjjkkkkkkk
               kkkkkkkk
             kkkkkkkkkkkK
            kjkkkkk  kkkKK
            jkkkk3333kkkKK
           kkkk333333kkkKKK
           kk333333333344KK
          kkk333333333344KKK
          kkk333333333344KKK
          kkk333333333344KKK
          kkk333333333344KKK
            33KKK3333KKK44
           3333333333334444
           3333K333333K4444
           4333K333433K4444
            33333334333444
            38833344333844
            38333333333444
            33343333343444
             3334www43344
              3334443334
               33333333
            rr  444444  rR
            rrr 444444 rRR
            rrr 444444 rRR
            rrll333344LLRR
          llllww3344sslLLLLL
        llkklllwwwwss4llLLLKKL
      llllkkllllwwssllllLLLKKLLL
  yyyyyyyyyklllllllllllllLLKKLLLLL
  ybbybbybKklllllllllllllLLKKLLLLL
  ybbybbybbklllllllllllllLLKKLLLLL
  yyyyyyyyyylllllllllllllLLKKLLLLL
  wwwwwwwwwrlllllllllllllLLKKLLLLL
  wKKwwwKKwwlllllllllllllLLKKLLLLL
   KSKwwKSKklllllllllllllLLKKLLLLL
    llllllkklllllllllllllLLKKLLLLL
    llllllkklllllllllllllLLKKLLLLL`,
  mirjam: `




                mmmm
              qmmmmmmm
            mqmmmmmmmmmn
           mqmmmmmmmmmmnn
           mmmmmm222mmmnn
        mmmqmmmm22222mmnnnnn
         mmmmmm2222222mnnnn
         mmmmm222222223nnnn
         mmm222222222233nnn
         qmm222222222233nnn
         qmm222222222233nnn
        mmmm2nnn2222nnn3nnnn
        mmmm222222222233nnnn
         mmm22K222222K33nnn
         mmm22K222322K33nnn
         qmm282822328283nnn
         qm27722233222733nn
         mm27222222222333nn
        mmm22232222232333nnn
        mmmm222RRRRR2233nnnn
         mmmm2222222223nnnn
         mmmmn22222222nnnnn
         mmmmnn333333nnnnnn
         mmmmnn333333nnnnnn
        mmmmmnyyyyyyggnnnnnn
        mmmmmyyygyyyggunnnnn
        mmmmaygyyyygyguAnnSn S  S
        mmmaaayyyyggguAAAnrrrrrrrR
       ammmaaaaaayyguaaAAnrrrrrrrR
     aaaammmaaaaaygyuaaAnnwwwwwwws
   aaaaaaaaaaaaaayyguaaaAAwwkwkwws
   aaaaaaaaaaaaaauguuaaaAAwkkkkwws
   aaaaaaaaaaaaaaaaaaaaaAAwwkwkwws
   aaaaaaaaaaaaaaaaaaaaaAAwwkwkwws
   aaaaaaaaaaaaaaaaaaaaaAAwwkwkwws
   aaaaaaaaaaaaaaaaaaaaaAAwwwwwwws
   aaaaaaaaaaaaaaaaaaaaaAAssssssss
   aaaaaaaaaaaaaaaaaaaaaAAAAAAAAA`,
  samuel: `





              kkkkkk
            kkjkkkkkkk
           kjkkkjkkkkkK
          kkkjkkkkkkkkKK
          kj5555555556KK
         kkk5555555556KKK
         kk555555555566KK
         kk555555555566KK
         kk555555555566KK
          55555555555666
          55KKK5555KKK66
         5555555555556666
         5555K555555K6666
         6555K555655K6666
          55555556555666
          kk8555665558KK
          kk55kkkkkk56KK
          kk5555555556KK
           k55wwwww556K
           k555RRR5556K
            kkkkkkkkKK
              kkkkkk
              666666
              666666
          rrrr555666RRRR
        rrrrrr55666RRuuuuuuuuuuuuu
      rrrrrrtrr56RRRsuywywywwwwywu
    rrrrrrrrttrRRRRssuywywywwwwywu
  rrrrrrrrrrrttrrRssruwwwwwwwwwwwu
  rrrrrrrrrrrrrrrrrrrurwrwwwwrwrwu
  rrrrrrrrrrrrrrrrrrrurwrwwwwrwrwu
  rrrrrrrrrrrrrrrrrrruwwwwwwwwwwwu
  rrrrrrrrrrrrrrrrrrruBwwwwBwBwwwu
  rrrrrrrrrrrrrrrrrrruBwwwwBwBwwwu
  rrrrrrrrrrrrrrrrrrruuuuuuuuuuuuu
  rrrrrrrrrrrrrrrrrrrggRRRRRRRRRgg
  rrrrrrrrrrrrrrrrrrrggRRRRRRRRRgg`,
  ursula: `



                 wt
             wtttttttt
            tttwttttttts
           wtttttttwtttsss
          tttttttttttttsss
          tttttttttttttssss
         twtt2tt22tt2ttssss
        ttttt2tt22tt2tt3sss
       ttttt222222222233ssss
        twtt222222222233ssss
        tttt222222222233ssss
        tttt222222222233ssss
       tttttKKKKK22KKKKKssss
        tttKK222K22K223KKsss
        ttttK2K2KKKK2K3Ksss
         tttK2K2K23K2K3Kssss
          ttK222K23K223Ksss
         tttKKKKK33KKKKKss
           27222222222333s
           22232222232333
            222777772233
             2222222223
              22222222
               333333
               333333
               333333
           jjtttt2ssskkkk
         jjjjjyttsskujkkkkk
    sSSjjjjjjjjy222u3jjkkkkkk
   s jjSjjjjjjjjyjujjjjkkkkkkkk
   sjjjSjjjjjjjjjyjjjjjjkkkkkkkkk
   sjjjSjjjjjjjjygujjjjjkkkkkkkkk
  yyyyyyygjjjjjjyjujjjjjkkkkkkkkk
  yyyyyyygjjjjjjygujjjjjkkkkkkkkk
  yyrKrrygjjjjjjjgjjjjjjkkkkkkkkk
  yyrrrrygjjjjjjjggjjjjjkkkkkkkkk
  yyyrryygjjjjjjjgjjjjjjkkkkkkkkk
  yyyyyyygjjjjjjjggjjjjjkkkkkkkkk
  gggggggujjjjjjjjjjjjjjkkkkkkkkk`,
};

/* The eleven historic fountains, 28 x 46, in the order of the rules. */
const FOUNTAINS = [
  `
       K rrrwrrr
       K rrrwrrr
       K wwwwwww
       K rrrwrrr
       K rr wr
       KK    kj
        K   ykky
        K   n22
        K   nnn
        3 yyyygg
        2yyYyygug
        K yYyyg 2
        K  yyygu3
        K  RrrR S
        K  yygu S
        K  ygyu S
        K  yg gu
        K  tt ss
          kkk kkk
        ryyyyyyyyyR
          yegyege
         u yyyyyg
           rrmmRR
           rrmmRR
           rrmmRR
           eeEEcc
           yyyggu
           rrmmRR
           rrmmRR
         uurrmmRRuu
        w  eeEEcc  w
        w uyyyyggg w
     ssssssssssssssssss
   txrAAxAEAArAExrAAxAAss
   LElLElrllxlELleLElrElx
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
   tttttStttttttttttSssss
   tttttStttttttttttSssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `

       t    yy
       t   yggy
       t   wwww
       t   2223
       t    23
       t  wEEcw
      uuuwweEcww
       3wwweEcwww
        ww yggu 3
           yYgu y
          yyYguuuuu
          yyYgu y y
         yyyYgguw w
         yyYyggu
         yyYyygu
        yyyYyyggu
        yr ww rb rr
        23 23 32 23
        RR ww BB kk
        yyyyyyyyyyg
         ueyegeyeu
           rmrmRR
           rmrmRR
           rmrmRR
           rmrmRR
           yggguu
           rrymRR
           rrymRR
         uurrymRRuu
        w  eEeEcc  w
        w uyyyyggu w
    ssssssssssssssssssss
  ttxrAAxAEAArAExrAAxAAAsr
  tLElLElrllxlELleLElrElxl
 wwwwwwwwwwwwwwwwwwtttttttt
 ssssssSsssssssssssssSSSSSS
 ttttttSwwwwwwtttttttSsssss
 ttttttStttttttttttttSsssss
  tttttStttttttttttttSssss
  tttttStttttttttttttSssss
PPtttttStttttttttttttSssssPP
SSSSSSSSSSSSSSSSSSSSSzzzzzzz
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `
            nnn
           nnnnN
           n223N
           nn2N
          rrrrRR
         2rrrRRR2
         2 eeEEc33
         33yyygg3
          3eeEEEu
        uu eeEc gg gg
        ugyye22cgyg  g
        gyyyy22gyyu   g
       uyKyyyygggyu  g
       ggyyyygggygu g
        uwwyyygguggg
         yyyg yygu
        yyyg  yygu
        yg yg yg gu
        yyyyyyyyyyyg
         egyegyegye
          uyyyyygu
          rEmErERc
          rEyErgRc
          rEyErgRc
          yyyygggu
          rEmErERc
          rEmErERc
          rEmErERc
          rEmErERc
        uurEmErERcuu
       w  rEmErERc  w
       w uyyyyygggu w
     ssssssssssssssssss
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
   tttttStttttttttttSssss
   tttttStttttttttttSssss
ssssssssssssssssssssssssssss
tttttttttttttttttttttttttttt
SSSSSSSSSSSSSSSSSSSSSSSSSSSS
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `
        K
        Kww
        Kwwrr
        Kwwrrr
        Kwwrr
        Krr
        K   tss
        K  tsswr
        K  t22S
        K   23
        3 ttwssS
        2tttwssSS
        K ttwss 3
        K  twsS rr
        K  rrRR rR
        K  ts sS R
        K  ts sS
        K  tt ss
          SSS SSS
          yyyyyyyg
          ueyegeyu
           uyyygu
            bbbBj
            wwwBB
            bbbBj
            wwwBB
            bbbBj
            wwwBB
            yyggu
          uuyKyKguu
         w  gyyuu  w
         w  yyggu  w
     ssssssssssssssssss
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
   tttttStttttttttttSssss
   tttttStttttttttttSssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `
             r
      K     kjj
      K     j23
       K    223  tt
       K   ytssy tttt
      3 33yttssSy tKtw
        K  tssSS ttttt
         K rrssSttt
       tttttjjttttt
     s ttttttkkttss
     s tttttttktss 2
     s tts  ttssK nn2
      stt    tK s n23
      sts  eeKs   rrrR
      ss eeceKKee rrRR
       eeKeeceeee rrRR
     ee  eeceec  rrrRR
       yyyyyyyyyyyyyg
        tssSttssSttsS
         uyyyyyygu
           rybtegR
           rybtegR
           ybteyRg
           ybteyRg
           bteyrgB
           bteyrgB
           teyryBs
           teyryBs
           ygggggu
         uuyjyjgkuuu
        w  yjyjgku  w
        w  yjyjgku  w
     ssssssssssssssssss
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
   tttttStttttttttttSssss
   tttttStttttttttttSssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `
      j jj    j jj
    jjjjkkjjjkkkjjjKK
    kjjkkKjjkkkKkkkKK
     jk KKkjkKK  K k
      jj  jjk   jk
      jk  jkK   kK
       jj jkK  jk
        jjkkKkkk
         jjkkkK
         jjkkkK
         jjkkkK
         kkKKKK
         jjkkkK
        jjjkkkKK
        jj   kkK
        jj   kkK
        jk    kK
        jk    kK
       jjk    kkK
       wwwwwwwwwwwtts
       tttttttttttsss
        tttttttttsss
        tttttttttsss
        tttSSStSSsss
        tttttttttsss
        ttSStSSStsss
        tttttttttsss
        tttSSStSSsss
        tttttttttsss
        tttttttttsss
        tttttttttsss
        tttttttttsss
     ssssssssssssssssss
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
   tttttStttttttttttSssss
   tttttStttttttttttSssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `








             ts
            twsS
           ttwssS
          ssssSSSS
           ttwssS
          S ttss S
         S tttwss S
          SttwsssS
           ttwssS
            twsS
             ts
            twsS
         twwwttssS
         SSSSSSSSSS
         wtttttsssS
         wtttttsssS
         wtSSSSSSsS
         wtStttsSsS
         wtStttsSsS
       uuwtStttsSsSuu
      w  wtStttsSsS  w
      w  wtSSSSSSsS  w
      e  wtttttsssS  e
   ssssssssssssssssssssss
 ttAAEAAAAEAAAAEAAAAEAAAAss
 tEEEeEEEEEeEEEEEeEEEEEeEEs
wwwwwwwwwwwwwwwwwwwttttttttt
sssssssSsssssssssssssSSSSSSS
tttttttSwwwwwwtttttttSssssss
tttttttStttttttttttttSssssss
 ttttttStttttttttttttSsssss
 ttttttStttttttttttttSsssss
 ttttttStttttttttttttSsssss
PttttttStttttttttttttSsssssP
pttttttStttttttttttttSsssssp
SSSSSSSSSSSSSSSSSSSSSSzzzzzz
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `

            ss
           tssS
           wtsS
           ttSS
          wttss
         wwtttss s
         wtwttsS s
        ww wttss sS
        wt wttsS sS
        w  tttsS s
        ss ttssSss
          wwttsSS
         wwwttssSS
         wtwwttsSS
         ttwttssSS
         tt wttsS
        wtt wttsSS
        ssssssSSSS
         wtttssS
       wwtwttststsS
       tStwStsStsS
        SttwttssS
          twtsS
          SSSSSSSS
          wtttsssS
          wtttsssS
          wtttsssS
          wtttsssS
 wwwwwwwwwwwwwwwwwttttttsss
 StttwtttetttttttssswssseSS
  SStetttwttttssssssessSwS
    SwSSswsssssssSSSwSS w
     w   etttsssS   w   e
     ssssssssssssssssss w
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `

         w   S  S
         t   tssS
         w  wttsS
         w  wtSS
         wt ttssS
          wwttssss
           wttsS wwt
           wttsswts
           wtttswwt
           wttsstts
          wwttsSwst
          wwttsSSSS
         wwwttssSS
         wtwwttsSS
         ttwttssSS
         tt wttsSS
        wtt wttssS
        ssssssSSSS
         wtttssS
       wwtwttststsS
       tStwStsStsS
        SttwttssS
          twtsS
          SSSSSSSS
          wtttsssS
          wtttsssS
          wtttsssS
          wtttsssS
 wwwwwwwwwwwwwwwwwttttttsss
 StttwtttetttttttssswssseSS
  SStetttwttttssssssessSwS
    SwSSswsssssssSSSwSS w
     w   etttsssS   w   e
     ssssssssssssssssss w
   ttEAAAAEAAAAEAAAAEAAss
   tEeEEEEEeEEEEEeEEEEEes
  wwwwwwwwwwwwwwwwtttttttt
  ssssssSsssssssssssSSSSSS
  ttttttSwwwwwttttttSsssss
  ttttttStttttttttttSsssss
PPPtttttStttttttttttSssssPPP
pSSSSSSSSSSSSSSSSSSSSzzzzzzp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `





           SwtssS
          wwwwttssS
           StwtsS
          wtwttsstS
          tSwtSssSS
          wtwttssSS
           twttsSS
            wtsS
             ts
            twsS
          wwwtttssS
         SSSSSSSSSS
         wtttttsssS
         wtttttsssS
      jkkwtttttsssS  kkj
     jj  wttjjjkssS    jj
    e    wttjjjkssS    e
    w    wttjjjkssS    w
    w    wtttttsssS    w
    e    wtttttsssS    e
    w    wtttttsssS    w
    w    wtttttsssS    w
    elrLrxlLrlrxLlrLrxle
    w LlrlLlrLlLrlLlL  w
  sssssssssssssssssssssss
 tAEAAAEAAAAEAAAEAAAAEAAs
tEEEeEEEEEeEEEEEEeEEEEeEEss
wwwwwwwwwwwwwwwwwwwttttttttt
stttttSttttttttttttSssssssss
 tttttSwwwwwttttttttSssssss
 tttttStwwwwtttttttsSsssssS
  ttttStttttttttttssSssssS
  SttttSttttttttttsSssssSS
   SSSSSSSSSSSSSSSSSSSSSS
     wt     wt      wt
    wtts   wtts    wtts
PPPPttsSPPPttsSPPPPttsSPPPPP
pppppsSPppppsSppppPpsSpppppp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
  `



        wwwwwwwtttss
        SttttttsssSS
         wtSwtsStsS
         tSttwtsSsS
          twStwsSs
          SttwtssS
           SSSSSS
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
           wSwtSs
         jjwSwtSsjj
        w wtttsssS w
        w SSSSSSSS w
        e wtttsssS e
       swssssssssssws
     ttAeAEAAAAEAAAeEss
     tEEwEEeEEEEEeEwEEs
    wwwwwwwwwwwwwwtttttt
    sssssSsssssssssSSSSS
    tttttSwwwwtttttSssss
    tttttStttttttttSssss
     ttttStttttttttSsss
     ttttStttttttttSsss
     ttttStttttttttSsss
PPwwwwwwwwwwwwwwwwtttttsssPP
pptttttttttttttttttsssssSSpp
pppppppppPppppppppppPppppppp
PppppppppppPppppppppppPppppp
ppPppppppppppPppppppppppPppp`,
];

const THINGS = {
  door: `
                     wwwwts
                     wwwtts
                   tttwwtsSss
                ttStttwwtsSsssSs
              ttttSttttwtsSsssSsss
            StttttSttttwtsssssSsssss
           tSttttttSttttsssssSssssssS
          tttStttttSiiiiiiiisSsssssSSs
         ttttSSttiiiddddddddiiissssSsss
        ttttttSiiddddddddddddddiisSsssss
       SStttttiiddddgyyyDygyddddiisssssss
      ttSStttiddddDgyyyyDgyyyyddddisssssSS
      ttttStidddyyDyyyyyDyyyyyDydddissSSss
     ttttttidddyygyDyyygDyyyyDDyydddiSSssss
     tttttiiddyygyyDyygyDyyygDyyyyddiisssss
    ttttttiddyygyyyyDgyyDyygDyyyygyddissssss
    SSSttidddDDyyyyyDyyyDygyDyyygyydddisssss
    tttSSiddygDDyyygyDDDDDDDyyygyyDDddissSSS
   ttttttiddgyyyDDgyDDgyyyDDyygyDDyyddiSSssss
   tttttiddgyyyyygDDyyyygyyyDgDDyyygyddisssss
   tttttiddyyyyygyDDyyyyyygyDDyyyygyyddisssss
   tttttiddyyyygyyDyygyyyyyygDyyygyyyddisssss
   SSSSSiHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHisssss
   SSSSSiDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDiSSSSS
   tttttidhhhhdhhhhdhhhHDhhhhdhhhhdhhhhisssss
   tttttidhhhhdhhhhdhhhHDhhhhdhhhhdhhhhisssss
   tttttidhDDDDDDDDDDDhHDhDDDDDDDDDDDhhisssss
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   SSSSSidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhiSSSSS
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   tttttidhDDDDDDDDDDDhHDhDuuuuDDDDDDhhisssss
   SSSSSidhhhhdhhhhdhhhHDhyYYyyghhdhhhhiSSSSS
   tttttidhhhhdhhhhdhhhHDhhuuuuhhhdhhhhisssss
   tttttidhDDDDDDDDDDDhHDhDDDDDDDDDDDhhisssss
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHhhhhhhhyyhHDhyyhhhhhhhHDhhisssss
   SSSSSidhDHhhhhhhhyghHDhyghhhhhhhHDhhiSSSSS
   tttttidhDHhhhhhhhguhHDhguhhhhhhhHDhhisssss
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   tttttidhDDDDDDDDDDDhHDhDDDDDDDDDDDhhisssss
   tttttidhhhhdhhhhdhhhHDhhhhdhhhhdhhhhisssss
   tttttidhhhhdhhhhdhhhHDhhhhdhhhhdhhhhisssss
   SSSSSidhDDDDDDDDDDDhHDhDDDDDDDDDDDhhiSSSSS
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHhhhhhhhHDhHDhDHhhhhhhhHDhhisssss
   tttttidhDHHHHHHHHHDhHDhDHHHHHHHHHDhhisssss
   SSSSSidhDDDDDDDDDDDhHDhDDDDDDDDDDDhhiSSSSS
   tttttidhhhhdhhhhdhhhHDhhhhdhhhhdhhhhisssss
   SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS
 wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww
 wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtttttttttttttttt
 SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS
tttttttttttttttttttttttttttttttttttttttttttttttt
tttttttttttttttttttttttttttttttsssssssssssssssss
SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS`,
  lantern: `
kkkkkkk
k    k
    kkk
   kkkkk
  kkkkkkk
  yYyyygk
 kyYYyygk
 kyYYyygk
 kyyyyygk
  yyyygk
 kkkkkkk
  kkkkk
   kkk
    k


`,
  number: `
 BBBBBBBBBBBBB
BwwwwwwwwwwwwwB
BwBBBBBBBBBBBwB
BwBBBwwBBBwwBwB
BwBBwwwBBwwwBwB
BwBBBwwBBBwwBwB
BwBBBwwBBBwwBwB
BwBBBwwBBBwwBwB
BwBBBwwBBBwwBwB
BwBBBwwBBBwwBwB
BwBBBBBBBBBBBwB
BwwwwwwwwwwwwwB
 BBBBBBBBBBBBB`,
  box: `
    x   r      x r      r    x     r
  rrx  rrx  l xrr   xrr l rrr  xrr  x
 lrrlx rrll rrlrrl rrrllrrlrx lrrl rrl
 LlrlLlLrlLlLrlLlLlrlLlLlrLlLlLrlLlrlL
  L lL LlL L LlL lL Ll L lLL L Ll LlL
  mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm
  nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn
  NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww
SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS`,
  boat: `
         tttttttttttttttttttttttt
        wwwwwwwwwwwwwwwwwwwwwwwwwws
        s  s     s     s     s   s
        s

      kk    gg    KK    nn    mm    ss
      22 nn 22 uu 33 tt 22 kk 22 KK 22
      rr 22 jj 22 ee 22 tt 33 aa 55 jj
      rr aa jj yy ee RR tt ll aa rr jj
w        aa    yy    RR    ll    rr   ww
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwws
 wtttttttttttttttttttttttttttttttttttss
  rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrR
   sssssssssssssssssssssssssssssssssS
  eEe  EEEeEE   EeEEEEEe  EEEeEE  Ee
     AAAA    AAAAA   AAAA     AAAA  AA


`,
  stone: `

    wwwwwwwwwwwwwwwwwwwwwwww
   ttttttttttttttttttttttttts
 wwwwwwwwwwwwwwwwwwwwwwwww
 wttttttttttttttttttttttttsSS
 wttttttttttttttttttttttttsSS
 wttttttttttttttttttttttttsSS
 wttttt4tt444t444t444tttttsSS
 wtttt44tttt4t4ttttt4tttttsSS
 wttttt4ttt4tt444t444tttttsSS
 wttttt4ttt4tt4t4t4tttttttsSS
 wtttt44ttt4tt444t444tttttsSS
 wttttttttttttttttttttttttsSS
 wttttttttttttttttttttttttsSS
 ssssssssssssssssssssssssssSS
   SSSSSSSSSSSSSSSSSSSSSSSsSS
 SS   SS     SSS    SS  SSS
  l  l   L l     l L   l  l
`,
  gear: `
          y   y
       yyyy   yyyy
        yyy   yyy
    y   yyyyyyyyy   g
   yyy yyyyyyyyyyg ggg
   yyyyyyyyyyyyygggggg
   yyyyyyyygggyggggggg
    yyyyy  ggg  ggggg
   yyyyy   ggg   ggggg
 y yyyy    ggg    gggg g
yyyyyyy    uuu    ggggguu
yyyyyygggguukuuuuuuggguuu
yyyyyyggggukkkuuuuuggu
   yyygggguukuuuuuuguu
   yyyy    uuu    guuu
  yyyyg    uuu    uuuuu
 yyyyggg   uuu   uuuuuuu
 yyyggggg  uuu  uuuuuuuu
  y  gggggguuuguuuuu  u
     ggggggggguuuuuu
      ggggggguuuuuu
     ggggggguuuuuuuu
      gg   uuu   uu
           uuu
           uuu`,
  brake: `
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          SSSSSSSSSSSSSSSSSSSSSSSSSS
                                                                                                          wttttSwwwwwwwwwwwSttssssss
      yyyyyyy         yyyyyyy                                                                             wttttSwwwwwwwwwwwSttssssss
         g               g                                                                                wttttSwwwwwwwwwwwSttssssss
         gg             gg                                                                                wttttSwwwwwwwwwwwSttssssss
          gg  yyyyyyy  gg         O                                                                  O    wttttSwwwwwwwwwwwSttssssss
           gyyYYYyyyyyg          O                                                                    O   SSSSSSSSSSSSSSSSSSSSSSSSSS
            yyYkkkkyyg          O                                                                      O  wttttttttttSttttttttsssSss
            ggkOokkkgg         OOOOOOOOOOOOOOOOOOOOOOOOOOOOO                   OOOOOOOOOOOOOOOOOOOOOOOOOO wttttttttttSttttttttsssSss
             gkookkkg           O                                                                      O  wttttttttttSttttttttsssSss
              ukkkku             O                                                                    O   wttttttttttSttttttttsssSss
            uu      uu            O                                                                  O    wttttttttttSttttttttsssSss
           uu        uu                                                                                   SSSSSSSSSSSSSSSSSSSSSSSSSS
                                                                                                          wttttStttttttttttSttssssss
                                                                                                          wttttStttttttttttSttssssss
                                                                                                          wttttStttttttttttSttssssss
                                                                                                          wttttStttttttttttSttssssss
                                                                                                          wttttStttttttttttSttssssss
                                                                                                          SSSSSSSSSSSSSSSSSSSSSSSSSS
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss
                                                                                                          wwwwwwwwwwwSttttttttsssSss`,
  flag: `
 y
 Syyyyyyyyyyy
 Syyyyyyyyyyyyy
 Syyiiyyyiiyyyy
 Syiiiyyiiiyyyg
 Syyiiyyyiiyyyg
 Syyiiyyyiiyyyg
 Syyiiyyyiiyygg
 Syyyyyyyyygggg
 Sggggyyyggg
 S
 S
 S
 S
 S
 S
 S
 S
 S
 S
 S
 S`,
  cat: `
         w  w
         wwww
 w      wkwwkw
t       wwwwws
t        wrws
w     wwwwwws
 ww ttwwwwwss
  wttttwwwwss
   wttwwwwsss
   wws    ws
   ws     ws
   ws     ws`,
  chimney: `
  mm mm mm
  nn nn nn
 wwwwwwwwwws
  tttttttss
  tttSttsss
  ttttttsss
  tStttttss
  ttttSttss
  ttttttsss
  tttSttsss
  ttttttsss
  tStttttss
  ttttSttss
  ttttttsss
  tttSttsss
  ttttttsss`,
  pigeon: `
              ss
             swws
            swwtts
           swwttts       sss
          swwttttS     sswwtS
          swwtttSS   sswwwttS
         swwttttS   swwwtttS
         swwtttSS  swwtttSS
         swwtttS  swwtttS
   sss   swwttSSssswttSS
  swwws ssswttsssssttS
 swwKwwsssssssssssssS
yywwwwwwwtttssssssssss
ggwwwEwwwwttttsssssssSSSS
  wweEewwwwttttssssssSSSSSSSS
  swwEewwwwwtttttsssss SSSSSSSS
   swwwwwwwwwtttttsss    SSSSS
    ssswwwwwttttsss
       ssssssssss
          y  y
      wwwwwwwwwwwww
      wSwwwwwwwwwSw
      wwSwwwwwwwSww
      wwwSwwwwwSwww
      wwwwSSrSSwwww
      wwwwwrrrwwwww
      sssssssssssss`,
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((b) => (b + 0.5) / 16);

/** The lit part of what lies behind a picture, with the short dithered seam the town has too. */
const BEHIND = {
  room: (x, y, b) => Math.hypot((x - 28) / 1.1, y - 6) / 26 + (b - 0.5) * 0.35 < 0.62,
  sky: (x, y, b) => y / 46 + (b - 0.5) * 0.22 > 0.42,
};

/** Rows of characters as paths, one for every colour. */
function paths(rows, w) {
  let out = "";
  for (const c of new Set(rows.join("").replaceAll(" ", ""))) out += `<path fill="${PAINT[c]}" d="${trace(w, rows.length, (x, y) => rows[y][x] === c)}"/>`;
  return out;
}
const rowsOf = (text) => text.slice(1).split("\n"), widest = (rows) => Math.max(...rows.map((r) => r.length));

/** One picture as SVG. `behind` is "room", "sky" or nothing; the colours of the first two come from the style sheet. more: scenes.js */
export function picture(text, behind, more = []) {
  const rows = rowsOf(text), h = rows.length, w = behind === "room" ? 36 : behind === "sky" ? 28 : widest(rows);
  let out = "";
  if (behind) out += `<path class="behind" d="M0 0h${w}v${h}H0z"/><path class="behind behind--lit" d="${trace(w, h, (x, y) => BEHIND[behind](x, y, BAYER[(y & 3) * 4 + (x & 3)]))}"/>`;
  out += paths(rows, w);
  for (const { name, x, y, text: own, w: wide, h: high } of more) {
    const r = rowsOf(own);
    out += `<svg x="${x}" y="${y}" width="${wide ?? widest(r)}" height="${high ?? r.length}" overflow="${wide ? "hidden" : "visible"}"><g class="moves-${name}">${paths(r, widest(r))}</g></svg>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" style="--w:${w};--h:${h}" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${out}</svg>`;
}

export const fountain = (no) => picture(FOUNTAINS[no - 1], "sky");

/** Fills every [data-pic] under `root`: the name of a person, a thing or a scene, or "fountain-3". */
export function drawPictures(root = document) {
  for (const el of root.querySelectorAll("[data-pic]")) {
    const name = el.dataset.pic, no = name.startsWith("fountain-") && +name.slice(9);
    const { text, more } = SCENES[name]?.() ?? { text: FACES[name] ?? THINGS[name] };
    el.innerHTML = no ? fountain(no) : picture(text, FACES[name] && "room", more);
    el.classList.add("is-drawn");
  }
}
