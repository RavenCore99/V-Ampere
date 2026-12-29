#!/usr/bin/env bash
set -eu
# node_modules lives on an executable filesystem even in a fuseblk checkout.
mkdir -p node_modules/.v-ampere
g++ -std=c++20 -O2 -Wall -Wextra native/player.cpp $(pkg-config --cflags --libs mpv) -o node_modules/.v-ampere/player
