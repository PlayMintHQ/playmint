// Bind a place to the town or market it describes. A nationality attached to
// a character, or a country name by itself, does not identify a city scene.
function cityTerms({enTown, enRegion, enPlace, frTown, frRegion}) {
  return new RegExp('\\b(?:' + [
    '(?:'+enRegion+')\\s+(?:'+enTown+')',
    '(?:'+enTown+')\\s+in\\s+(?:'+enPlace+')',
    '(?:'+frTown+')\\s+(?:'+frRegion+')'
  ].join('|') + ')\\b','g');
}
export const regionalCities = {
  sahel:{
    label:'African city', player:'traveler', enemy:'kilnbeast', cover:'sahel-cover',
    terms:cityTerms({enTown:'cit(?:y|ies)|towns?|markets?',enRegion:'(?:west[ -])?african|sahelian',
      enPlace:'(?:west\\s+)?africa',frTown:'villes?|cites?|marches?',
      frRegion:"africain(?:e)?s?|sahelien(?:ne)?s?|du\\s+sahel|d['’ ]afrique|en\\s+afrique"})
  },
  japan:{
    label:'Japanese city', player:'ninja', enemy:'ninja', cover:'japan-cover', arenaObstacle:'japan-cover',
    terms:cityTerms({enTown:'cit(?:y|ies)|towns?',enRegion:'(?:(?:traditional|feudal)\\s+)?japan(?:ese)?',
      enPlace:'(?:feudal\\s+)?japan',frTown:'(?:villes?|cites?)(?:\\s+(?:traditionnelles?|feodales?))?',
      frRegion:'japonaises?|(?:au|du)\\s+japon(?:\\s+feodal)?'})
  }
};
export const regionalCityTerms=Object.fromEntries(Object.entries(regionalCities).map(([id,city])=>[id,city.terms]));
export const regionalCityLabels=Object.fromEntries(Object.entries(regionalCities).map(([id,city])=>[id,city.label]));
