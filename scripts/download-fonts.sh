#!/bin/sh
# Downloads Gentium fonts to fonts/ folder
# Usage: ./download-fonts.sh

cd "$(dirname "$0")"

# Create a fonts folder
mkdir -p ../fonts
cd ../fonts/

# Download the zip file
curl -L -o Gentium-7.000.zip https://software.sil.org/downloads/r/gentium/Gentium-7.000.zip

# Extract the zip file
unzip Gentium-7.000.zip

mkdir -p gentium
# Move the ttf files to the fonts folder
mv Gentium-7.000/*.ttf ./gentium/

# Remove the zip file and the extracted folder
rm -rf Gentium-7.000.zip Gentium-7.000/
