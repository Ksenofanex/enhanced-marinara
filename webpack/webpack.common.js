const webpack = require("webpack");
const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");
const srcDir = path.join(__dirname, "..", "src");
const fs = require("fs");

// Define entry points
const entries = {
  options: path.join(srcDir, 'options/index.tsx'),
  background: path.join(srcDir, 'background/background.ts'),
  phaseCompletion: path.join(srcDir, 'phaseCompletion/index.tsx'),
  offscreen: path.join(srcDir, 'offscreen/offscreen.ts'),
  popup: path.join(srcDir, 'popup/index.tsx')
};

// Add content_script only if it exists
const contentScriptPath = path.join(srcDir, 'content/content_script.tsx');
if (fs.existsSync(contentScriptPath)) {
  entries.content_script = contentScriptPath;
}

module.exports = {
    entry: entries,
    output: {
        path: path.join(__dirname, "../dist/js"),
        filename: "[name].js",
        // Lazily-loaded route chunks. Named rather than numbered so the file on
        // disk says what it is, and so the name is stable across builds.
        chunkFilename: "[name].chunk.js",
    },
    optimization: {
        /*
         * Two vendor chunks rather than one.
         *
         * Everything used to land in a single `vendor` bundle shared by both
         * pages, so phaseComplete.html -- which opens at the end of every phase
         * and renders a heading, a button and some tomatoes -- was parsing
         * recharts, date-fns, react-router, lodash and tippy along with it.
         *
         * Chunk names are fixed rather than generated, because the script tags
         * in public/*.html are written by hand.
         */
        splitChunks: {
            cacheGroups: {
                // Shared by the options page and the completion page.
                react: {
                    name: "vendor-react",
                    test: /[\\/]node_modules[\\/](react|react-dom|scheduler|object-assign)[\\/]/,
                    chunks(chunk) {
                        return chunk.name === 'options'
                            || chunk.name === 'phaseCompletion'
                            || chunk.name === 'popup';
                    },
                    priority: 20,
                    enforce: true,
                },
                // Routing: loaded with the options shell, used by the header.
                options: {
                    name: "vendor-options",
                    test: /[\\/]node_modules[\\/]/,
                    chunks(chunk) {
                        return chunk.name === 'options';
                    },
                    priority: 10,
                    enforce: true,
                },
                /*
                 * Charts, tooltips and date maths, reached only from the lazily
                 * loaded history route.
                 *
                 * Webpack's built-in `defaultVendors` group already pulled these
                 * out of the async chunk, but under a numeric name -- this only
                 * gives the file on disk a name that says what it holds.
                 */
                history: {
                    name: "vendor-history",
                    test: /[\\/]node_modules[\\/]/,
                    chunks: "async",
                    priority: 5,
                    reuseExistingChunk: true,
                },
            },
        },
    },
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                use: "ts-loader",
                exclude: /node_modules/,
            },
            {
                use: [
                    "style-loader",
                    "css-loader",
                    {
                        loader: "postcss-loader",
                        options: {
                            postcssOptions: {
                                ident: "postcss",
                                plugins: ["tailwindcss", "autoprefixer"],
                            },
                        },
                    },
                ],
                test: /\.css$/i,
            },
        ],
    },
    resolve: {
        extensions: [".ts", ".tsx", ".js"],
    },
    plugins: [
        new CopyPlugin({
            patterns: [{ from: ".", to: "../", context: "public" }],
            options: {},
        }),
    ],
};
