// Pin the timezone so date bucketing is exercised against a real, non-UTC
// offset. Istanbul is UTC+3 year-round (no DST since 2016), which is the exact
// configuration that surfaced the "saved one day earlier" bug -- under a UTC
// test runner these assertions would pass even with the bug present.
process.env.TZ = 'Europe/Istanbul';

module.exports = {
    "roots": [
        "src"
    ],
    "setupFiles": [
        "<rootDir>/src/test-setup.ts"
    ],
    "transform": {
        "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.test.json" }]
    },
};
