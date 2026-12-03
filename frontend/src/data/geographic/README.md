# GeoNames data attribution

The `regions.json` file and the country-prefix JSON files under `cities/` are
adapted from the GeoNames `admin1CodesASCII.txt` and `cities15000.zip` exports:

- https://download.geonames.org/export/dump/admin1CodesASCII.txt
- https://download.geonames.org/export/dump/cities15000.zip
- Export format and coverage notes: https://download.geonames.org/export/dump/readme.txt

GeoNames geographical data is licensed under the Creative Commons Attribution
4.0 License (CC BY 4.0):
https://creativecommons.org/licenses/by/4.0/

This product includes GeoNames geographical data, available from
https://www.geonames.org/ under CC BY 4.0. The source rows have been filtered,
sorted, reduced to country, subdivision, and place-name fields, and split by
ISO country-code prefix for lazy loading.

The exports are provided as-is and do not guarantee accuracy, timeliness, or
completeness. `cities15000` includes cities with a population over 15,000 or
capital cities (about 25,000 records in GeoNames' documented extract); it is
not a complete locality directory. Absence from these suggestion lists does
not mean a place or subdivision is invalid. Checkout fields remain editable
and accept manually entered values.

The packaged snapshot contains 3,865 subdivision records from 228 country
codes and 34,163 city records from 244 country codes. City suggestions are
shown only when a record can be matched to the selected subdivision code.
