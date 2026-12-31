#!/usr/bin/env bash
set -eu
# node_modules lives on an executable filesystem even in a fuseblk checkout.
mkdir -p node_modules/.v-ampere
g++ -std=c++20 -O2 -Wall -Wextra native/player.cpp $(pkg-config --cflags --libs mpv) -o node_modules/.v-ampere/player

if [[ ${V_AMPERE_TEXTURE:-0} == 1 ]]; then
  g++ -std=c++20 -O2 -Wall -Wextra -DAMP_TEXTURE native/player.cpp $(pkg-config --cflags --libs mpv epoxy gbm) -o node_modules/.v-ampere/player-gl
  g++ -std=c++20 -O2 -Wall -Wextra -shared -fPIC -I/usr/include/node native/descriptor.cpp -o node_modules/.v-ampere/descriptor.node
fi
