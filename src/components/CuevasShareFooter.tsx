import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

// Original coin artwork on its 48x48 pixel grid. Inline paths render on the first
// draw, so ViewShot never has to wait for a PNG to decode.
const COIN_PIXELS = [
  "................................................",
  "................................................",
  "................................................",
  "...................kkkkkkkkk....................",
  "................kkkmmmmmmmmmkkk.................",
  "..............kkmmmmmmmmmmmmmwwkk...............",
  "............kkmmmmmbbbbbbbbbmwwwwkk.............",
  "...........kmmmmbbbwwwsssswwbbbwwwwk............",
  "..........kmmmbbwwwwwsssswwwwwwbbwwwk...........",
  ".........kmmbbwwwwwwsssswwwwwwwwwbbwwk..........",
  "........kmmbwwwwwwwsssswwwwwwwwwwwwbwwk.........",
  ".......kttbwwwwwwwsssswwwwkkkkwwwwwwbwwk........",
  "......kttbwwwwwwwsskkkkwwwkttkwwwwwwwbwwk.......",
  ".....kttbwwwwwwwssskttkwwwkmmkwwwwwwwwbwwk......",
  ".....kttbwwwwwwsssskwwkwwwkmmkwwwwwwwwbwwk......",
  "....kwwbwwwwwwsssswkwwkwwwkwwkwwwwwwwwwbwwk.....",
  "....kwwbwwwwwsssswwkkkkkkkkkkkkkwwwwwwwbwwk.....",
  "...kwwbwwwwwsssswwwkwwwwwwwwwwwkwwwwwwwsbwwk....",
  "...kwwbwwwwsssswwwkwwwwwwwwwwwwkwwwwwwssbmmk....",
  "...kmmbwwwsssswwwkwwwwkwwkwwwwwkwwwwwsssbmmk....",
  "..kmmbwwwsssswwwkwwwwwkwwkwwkkkkwwwwsssssbttk...",
  "..kmmbwwsssswwwkwwwwwwkkkkkkkwwkwwwssssssbmmk...",
  "..kttbwsssswwwkwwwwwwkkwwwwwkmmkwwsssssssbwwk...",
  "..kttbsssswwwkwwkkkkkwwwwwwwwkmkwssssssssbwwk...",
  "..kttbssswwwkwwwwwwkwwwwwwwwwwkksssssssssbwwk...",
  "..kttbsswwwwwkwwwwwwkwwwwwwwwwwssssssssswbwwk...",
  "..kttbswwwwwwwkwwwwwwkwwwwwkwwssssssssswwbwwk...",
  "..kttbwwwwwwwwwkwwwwwwkwwwkmkssssssssswwwbwwk...",
  "..kwwbwwwwwwwwwwkkkkkkkkwkmmtkssssssswwwwbwwk...",
  "...kwwbwwwwwwwwwwkwwwwwkkwmtttkssssswwwwbwwk....",
  "...kttbwwwwwwwwwwkkwwwwkwssstkssssswwwwwbwwk....",
  "...kttbwwwwwwwwwwktkwwwksssskssssswwwwwwbwwk....",
  "....kttbwwwwwwwwwkttkkmmmmkkksssswwwwwwbwwk.....",
  "....kttbwwwwwwwwwkwwkwkmkkttkssswwwwwwwbmmk.....",
  ".....kttbwwwwwwwwkwwkwwkskmmksswwwwwwwbmmk......",
  ".....kmmbwwwwwwwwkkkkwssskkkkswwwwwwwwbttk......",
  "......kmmbwwwwwwwwwwwsssssssswwwwwwwwbttk.......",
  ".......kttbwwwwwwwwwsssssssswwwwwwwwbttk........",
  "........kttbwwwwwwwsssssssswwwwwwwwbttk.........",
  ".........kmmbbwwwwsssssssswwwwwwwbbttk..........",
  "..........ktttbbwsssssssswwwwwwbbmmmk...........",
  "...........kttttbbbssssswwwwbbbmmmmk............",
  "............kkwwwwwbbbbbbbbbtttttkk.............",
  "..............kkwwwwtttttttttttkk...............",
  "................kkktttttttttkkk.................",
  "...................kkkkkkkkk....................",
  "................................................",
  "................................................",
];
const COIN_COLORS = {
  k: "#181425",
  m: "#821d63",
  w: "#ffffff",
  b: "#9badb7",
  s: "#eceeef",
  t: "#59f5de",
};
const COIN_PATHS = Object.entries(COIN_COLORS).map(([ink, fill]) => {
  let d = "";
  COIN_PIXELS.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const start = x++;
      while (row[x] === row[start]) x++;
      if (row[start] === ink) d += `M${start} ${y}h${x - start}v1h-${x - start}z`;
    }
  });
  return { fill, d };
});

interface Props {
  coinSize: number;
  style?: StyleProp<ViewStyle>;
  textStyle: StyleProp<TextStyle>;
}

export function CuevasShareFooter({ coinSize, style, textStyle }: Props) {
  return (
    <View style={[styles.row, style]}>
      <Text style={textStyle}>cuevas</Text>
      <Svg width={coinSize} height={coinSize} viewBox="0 0 48 48" accessible={false}>
        {COIN_PATHS.map(({ fill, d }) => <Path key={fill} fill={fill} d={d} />)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
