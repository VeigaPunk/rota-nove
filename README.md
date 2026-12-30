# Rota Nove

Corrida infinita em 3D: o correio expresso entre o sol de Ipanema e a noite de Manhattan. Deslize para trocar de pista, pular e rolar, suba nos trens, junte moedas, cumpra missões e libere mensageiros.

Grátis, sem anúncios, sem conta e sem internet. Em português e inglês.

**[Instalar com um toque](https://github.com/VeigaPunk/rota-nove/raw/downloads/rota-nove.apk)** (Android 8 ou mais novo). Toque no link pelo celular, abra o arquivo baixado e permita instalar desta fonte. Todas as versões ficam em [Releases](https://github.com/VeigaPunk/rota-nove/releases/latest).

*A 3D endless runner: the express mail between the Ipanema sun and the Manhattan night. Swipe to switch lanes, jump and roll, climb the trains, collect coins, finish missions and unlock messengers. Free, with no ads, no account and no network. In Portuguese and English. Download the APK from the link above (Android 8 or newer).*

## Como foi feito

O jogo inteiro foi feito em um celular Android, no OPD Code, a partir de pedidos escritos em inglês. O DeepSeek V4.1 Flash 1214 escreveu a primeira versão. O Kimi K3.2 Flash refez a arte, corrigiu falhas e ajustou a jogabilidade. O aplicativo Android em volta do jogo e os ícones foram feitos com o Claude.

*The whole game was made on an Android phone, in OPD Code, from requests written in English. DeepSeek V4.1 Flash 1214 wrote the first version. Kimi K3.2 Flash redid the art, fixed faults and tuned the game feel. The Android app around the game and its icons were made with Claude.*

## Run it

The web game is at the root and plays with no network. Serve the folder and open it in a browser:

```bash
python3 -m http.server 8000
```

Swipe, or use the arrow keys. `P` pauses.

## Android

`android/` is a small WebView app, with no permissions, that carries the web files tracked by git. It needs JDK 17 or newer and the Android SDK (platform 36):

```bash
cd android && ./gradlew :app:assembleRelease
```

Without a signing key the APK comes out unsigned, at `android/app/build/outputs/apk/release/`. To sign it, point `ROTA_NOVE_SIGNING` at a properties file outside the repository with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. It never uses the debug key for a release.

## Others' work

- [three.js](https://threejs.org) 0.160.0, MIT license (`vendor/three-0.160.0/LICENSE`)
- Barlow Condensed and Space Grotesk, SIL Open Font License 1.1 (`vendor/fonts/OFL-*.txt`)

OPD Code is independent, not made or endorsed by Open Design, DeepSeek or Moonshot AI.
