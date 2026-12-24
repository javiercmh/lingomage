# Word frequency lists

`de.txt`, `en.txt`, `es.txt`, `fr.txt`, `ja.txt` and `ru.txt` are the small word lists of [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1 by Robyn Speer, written out by `scripts/word-frequency/build.py`. Line *i* (counted from 0) holds the words at −*i* centibels, separated by spaces, so a word's Zipf frequency is 9 − *i* / 100. Each list covers words with a Zipf value of at least 3.

## Licence

This folder is licensed differently from the rest of LingoMage. The data is redistributed under the [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/) licence. Changes made here: the lists were converted from wordfreq's msgpack format to plain text, with no words added, removed or reordered.

From wordfreq's licence notice:

- wordfreq contains data extracted from Google Books Ngrams (http://books.google.com/ngrams) and Google Books Syntactic Ngrams (http://commondatastorage.googleapis.com/books/syntactic-ngrams/index.html), used with acknowledgement of Google Books Ngram Viewer as the source.
- It contains data derived from Creative Commons-licensed sources, including Wikipedia (http://www.wikipedia.org).
- It contains data from OPUS OpenSubtitles 2018 (http://opus.nlpl.eu/OpenSubtitles.php), whose data originates from the OpenSubtitles project (http://www.opensubtitles.org/).
- It contains data from the SUBTLEX word lists, including SUBTLEX-DE, created by Marc Brysbaert et al. and used with his permission. SUBTLEX is freely available data.

Credit wordfreq to Robyn Speer:

> Robyn Speer. (2022). rspeer/wordfreq: v3.0 (v3.0.2). Zenodo. https://doi.org/10.5281/zenodo.7199437
