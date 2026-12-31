const TRACKS = {
  0: {
    id: 0,
    name: 'Meadow Circuit',
    description: 'Simple circuit with wide, flowing turns.',
    roadWidth: 22,
    skyColor: '#87b5d8',
    fogColor: '#b7d1e3',
    groundColor: '#3f5f32',
    theme: 'meadow',
    laps: 3,
    points: [
      [0, 0],
      [90, 0],
      [150, -35],
      [155, -105],
      [95, -155],
      [0, -160],
      [-95, -140],
      [-145, -80],
      [-120, -15],
      [-55, 0]
    ]
  },
  1: {
    id: 1,
    name: 'Alpine Ridge',
    description: 'Mountain racing track with sweeping curves and hairpins.',
    roadWidth: 19,
    skyColor: '#6f9ec4',
    fogColor: '#a8c2d6',
    groundColor: '#4c5b47',
    theme: 'mountain',
    laps: 3,
    points: [
      [0, 0],
      [85, 0],
      [145, -40],
      [125, -100],
      [55, -90],
      [35, -150],
      [110, -195],
      [45, -245],
      [-65, -230],
      [-135, -170],
      [-115, -95],
      [-160, -40],
      [-95, 0]
    ]
  },
  2: {
    id: 2,
    name: 'Grand Prix Pro',
    description: 'Technical racing circuit with chicanes and fast straights.',
    roadWidth: 18,
    skyColor: '#5c8ab5',
    fogColor: '#98b4cc',
    groundColor: '#364d2d',
    theme: 'circuit',
    laps: 3,
    points: [
      [0, 0],
      [115, 0],
      [175, -25],
      [195, -95],
      [130, -120],
      [105, -75],
      [45, -90],
      [60, -165],
      [135, -190],
      [115, -250],
      [-15, -255],
      [-105, -210],
      [-85, -145],
      [-155, -100],
      [-145, -25],
      [-75, 0]
    ]
  }
};

function getTrackList() {
  return Object.values(TRACKS).map(({ id, name, description, roadWidth, laps }) => ({
    id,
    name,
    description,
    roadWidth,
    laps
  }));
}

module.exports = { TRACKS, getTrackList };
