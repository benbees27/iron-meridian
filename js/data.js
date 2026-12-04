// Static game data. Numbers are this game's own balance values.
const RES = ['steel', 'oil', 'aluminium', 'rubber', 'tungsten', 'chromium'];
const RES_KEY = { S: 'steel', O: 'oil', A: 'aluminium', R: 'rubber', T: 'tungsten', C: 'chromium' };
function parseRes(s) { const o = {}; for (const t of (s || '').split(' ')) if (t) o[RES_KEY[t[0]]] = +t.slice(1); return o; }

const TERRAIN = {
  plains:   { n: 'Plains',    atk: 1.0,  w: 80, wx: 40, mv: 1.0,  arm: 1.0 },
  forest:   { n: 'Forest',    atk: 0.85, w: 70, wx: 35, mv: 0.75, arm: 0.8 },
  hills:    { n: 'Hills',     atk: 0.75, w: 80, wx: 40, mv: 0.8,  arm: 0.85 },
  mountain: { n: 'Mountains', atk: 0.5,  w: 75, wx: 25, mv: 0.55, arm: 0.6 },
  marsh:    { n: 'Marsh',     atk: 0.6,  w: 50, wx: 25, mv: 0.5,  arm: 0.6 },
  desert:   { n: 'Desert',    atk: 1.0,  w: 90, wx: 45, mv: 0.9,  arm: 1.0 },
  urban:    { n: 'Urban',     atk: 0.7,  w: 96, wx: 32, mv: 0.9,  arm: 0.7 },
};

// [tag, name, lon, lat, popM, civ, mil, dock, infra, res, vp, flags]
// flags: C capital, P port, N non-core (colony), F# forts, D demilitarised, c:TAG claimed by TAG
const STATE_DEFS = [
  ['SWI','Bern',7.45,46.95,1.5,1,0,0,4,'',10,'C F3'],['SWI','Zürich',8.54,47.37,1.5,2,1,0,4,'',5,'F2'],['SWI','Geneva',6.14,46.2,0.6,1,0,0,4,'',3,'F1'],['SWI','Ticino',9.0,46.5,0.5,0,0,0,3,'',1,'F4'],
  ['BEL','Brussels',4.35,50.85,2,2,0,0,5,'',20,'C'],['BEL','Antwerp',4.4,51.22,1.5,1,0,0,5,'',10,'P'],['BEL','Ghent',3.72,51.05,2,1,0,0,5,'',3,'P'],['BEL','Liège',5.57,50.63,1.5,1,1,0,4,'S6',5,'F3'],['BEL','Belgian Ardennes',5.6,49.9,0.8,0,0,0,3,'',1,''],
  ['HOL','Amsterdam',4.9,52.37,2,2,0,1,5,'',20,'C P'],['HOL','Rotterdam',4.48,51.92,2,1,0,1,5,'',10,'P'],['HOL','Gelderland',5.9,52.0,2,1,0,0,4,'',3,''],['HOL','Groningen',6.57,53.22,1.5,0,0,0,4,'',1,'P'],['HOL','Brabant',5.47,51.44,1.5,1,0,0,4,'',3,''],
  ['DEN','Copenhagen',12.57,55.68,1.5,1,0,1,4,'',20,'C P'],['DEN','Jutland',10.2,56.15,1.5,1,0,0,4,'',3,'P'],['DEN','South Jutland',9.2,55.2,0.6,0,0,0,4,'',1,'P'],
  ['AUS','Vienna',16.37,48.2,2.5,2,1,0,4,'',20,'C'],['AUS','Linz',14.3,48.3,1,1,0,0,4,'S3',3,''],['AUS','Graz',15.44,47.07,1,0,1,0,3,'S3',3,''],['AUS','Innsbruck',11.4,47.27,0.8,0,0,0,3,'',3,''],['AUS','Salzburg',13.05,47.8,0.5,0,0,0,3,'',1,''],
  ['CZE','Prague',14.42,50.08,2.5,2,1,0,4,'',20,'C'],['CZE','Sudetenland (West)',12.9,50.2,1.5,1,0,0,4,'',3,'F2 c:GER'],['CZE','Sudetenland (North)',15.05,50.77,1.2,1,0,0,4,'',3,'F2 c:GER'],['CZE','Pilsen',13.37,49.75,1.2,1,2,0,4,'',5,''],['CZE','Budweis',14.47,48.97,0.8,0,0,0,3,'',1,'F1'],['CZE','Brno',16.6,49.2,2.5,1,1,0,4,'',10,''],['CZE','Ostrava',18.28,49.83,1,1,0,0,4,'S6',3,''],['CZE','Bratislava',17.1,48.15,1.5,1,0,0,3,'',5,''],['CZE','Banská Bystrica',19.15,48.73,1,0,0,0,2,'',1,''],['CZE','Košice',21.25,48.72,0.8,0,0,0,2,'',3,'c:HUN'],['CZE','Ruthenia',22.8,48.4,0.7,0,0,0,1,'',1,'c:HUN'],
  ['HUN','Budapest',19.04,47.5,3,2,1,0,4,'',20,'C'],['HUN','Győr',17.6,47.7,1.5,1,0,0,3,'A6',3,''],['HUN','Pécs',18.23,46.07,1.2,0,0,0,3,'O1',3,''],['HUN','Szeged',20.15,46.25,1.5,0,0,0,3,'',3,''],['HUN','Debrecen',21.6,47.53,1.5,0,0,0,3,'',3,''],['HUN','Miskolc',20.8,48.1,1,0,1,0,3,'S3',3,''],
  ['ALB','Tirana',19.82,41.33,0.6,0,0,0,1,'',10,'C P'],['ALB','Vlorë',19.6,40.4,0.4,0,0,0,1,'C4 O2',1,'P'],
  ['BUL','Sofia',23.32,42.7,1.5,1,1,0,3,'',20,'C'],['BUL','Plovdiv',24.75,42.15,1.5,0,0,0,2,'',3,''],['BUL','Varna',27.92,43.2,1,0,0,0,2,'',5,'P'],['BUL','Burgas',27.47,42.5,0.6,0,0,0,2,'',1,'P'],['BUL','Pleven',24.6,43.4,1.2,0,0,0,2,'',1,''],
  ['GRE','Athens',23.73,37.98,1.5,1,1,1,3,'',20,'C P'],['GRE','Peloponnese',22.37,37.5,1.2,0,0,0,2,'',3,'P'],['GRE','Thessaly',22.42,39.64,0.8,0,0,0,2,'C4',3,''],['GRE','Epirus',20.85,39.67,0.4,0,0,0,1,'',1,''],['GRE','Thessaloniki',22.94,40.64,1.5,1,0,0,3,'',10,'P'],['GRE','Western Thrace',25.87,40.85,0.5,0,0,0,2,'',1,'P F1'],['GRE','Crete',25.13,35.34,0.4,0,0,0,2,'',3,'P'],
  ['YUG','Belgrade',20.46,44.82,1.5,2,1,0,3,'',20,'C'],['YUG','Zagreb',15.98,45.81,2.5,1,1,0,3,'',10,''],['YUG','Ljubljana',14.5,46.05,1.2,1,0,0,3,'',5,''],['YUG','Sarajevo',18.41,43.86,2,0,0,0,2,'S6',5,''],['YUG','Split',16.44,43.51,0.8,0,0,1,2,'A6',3,'P'],['YUG','Kotor',18.77,42.42,0.4,0,0,0,1,'',1,'P'],['YUG','Skopje',21.43,42.0,1.5,0,0,0,2,'',3,''],['YUG','Niš',21.9,43.32,1.5,0,0,0,2,'C2',3,''],['YUG','Novi Sad',19.84,45.25,1.6,0,0,0,3,'',3,''],['YUG','Kosovo',21.17,42.66,0.6,0,0,0,1,'C6',1,''],
  ['ROM','Bucharest',26.1,44.43,3,2,1,0,3,'',20,'C'],['ROM','Ploiești',26.03,44.94,1,1,0,0,3,'O30',10,''],['ROM','Constanța',28.63,44.17,0.8,0,0,1,3,'',5,'P'],['ROM','Iași',27.6,47.16,2.5,0,0,0,2,'',5,''],['ROM','Bessarabia',28.83,47.0,3,0,0,0,2,'',5,'c:SOV'],['ROM','Bukovina',25.93,48.29,0.9,0,0,0,2,'',3,'c:SOV'],['ROM','Cluj',23.6,46.77,2.5,1,0,0,2,'',5,'c:HUN'],['ROM','Timișoara',21.23,45.75,1,1,0,0,3,'',3,''],['ROM','Craiova',23.8,44.33,1.5,0,0,0,2,'',3,''],['ROM','Brașov',25.6,45.65,1,0,1,0,3,'',3,''],['ROM','Southern Dobruja',27.3,44.0,0.4,0,0,0,2,'',1,'c:BUL'],['ROM','Oradea',21.9,47.07,1.2,0,0,0,2,'',3,'c:HUN'],
  ['EST','Tallinn',24.75,59.44,0.6,1,0,0,3,'O2',10,'C P'],['EST','Tartu',26.72,58.38,0.5,0,0,0,2,'',1,''],
  ['LAT','Riga',24.1,56.95,1,1,0,0,3,'',10,'C P'],['LAT','Latgale',26.52,55.87,0.5,0,0,0,2,'',1,''],['LAT','Courland',21.0,56.5,0.5,0,0,0,2,'',1,'P'],
  ['LIT','Kaunas',23.9,54.9,1.2,1,0,0,3,'',10,'C'],['LIT','Memel',21.13,55.7,0.15,0,0,0,3,'',3,'P c:GER'],['LIT','Šiauliai',23.3,55.93,0.7,0,0,0,2,'',1,''],
  ['POL','Warsaw',21.0,52.23,5,2,1,0,4,'',30,'C'],['POL','Łódź',19.45,51.75,3,1,1,0,3,'',5,''],['POL','Poznań',16.9,52.4,3,1,0,0,4,'',10,''],['POL','Pomorze',18.55,54.5,1.5,0,0,1,3,'',5,'P c:GER'],['POL','Katowice',19.0,50.26,1.5,1,1,0,4,'S8',5,''],['POL','Kraków',19.95,50.06,3,1,1,0,3,'',10,''],['POL','Lwów',24.0,49.84,3.5,1,0,0,3,'O2',10,''],['POL','Lublin',22.57,51.25,2.5,0,0,0,3,'',3,''],['POL','Białystok',23.15,53.13,1.5,0,0,0,2,'',3,''],['POL','Wilno',25.28,54.69,1.5,0,0,0,2,'',5,''],['POL','Polesie',26.1,52.1,1.2,0,0,0,1,'',1,''],['POL','Volhynia',25.3,50.75,2,0,0,0,2,'',1,''],['POL','Tarnopol',25.6,49.55,2.5,0,0,0,2,'',1,''],['POL','Kielce',20.6,50.9,2.5,1,1,0,3,'',3,''],['POL','Nowogródek',25.8,53.6,1,0,0,0,2,'',1,''],
  ['FIN','Helsinki',24.94,60.17,1,1,0,0,3,'',20,'C P'],['FIN','Turku',22.27,60.45,0.5,0,0,1,3,'',5,'P'],['FIN','Tampere',23.76,61.5,0.5,1,0,0,2,'',3,''],['FIN','Viipuri',28.75,60.7,0.5,0,0,0,2,'',10,'P F4'],['FIN','Sortavala',30.7,61.7,0.2,0,0,0,1,'',1,'F1'],['FIN','Kuopio',27.68,62.89,0.4,0,0,0,1,'',1,''],['FIN','Oulu',25.47,65.01,0.4,0,0,0,1,'',3,'P'],['FIN','Lapland',25.72,66.5,0.1,0,0,0,1,'',1,''],['FIN','Petsamo',31.1,69.55,0.01,0,0,0,1,'C2',1,'P'],['FIN','Vaasa',21.6,63.1,0.4,0,0,0,2,'',1,'P'],
  ['NOR','Oslo',10.75,59.91,1,1,0,0,3,'',20,'C P'],['NOR','Bergen',5.32,60.39,0.4,0,0,1,2,'',5,'P'],['NOR','Kristiansand',8.0,58.15,0.4,0,0,0,2,'',3,'P'],['NOR','Trondheim',10.4,63.43,0.4,0,0,0,2,'A4',5,'P'],['NOR','Narvik',17.43,68.44,0.3,0,0,0,1,'',3,'P'],['NOR','Tromsø',18.95,69.65,0.2,0,0,0,1,'',1,'P'],['NOR','Hedmark',11.0,61.0,0.4,0,0,0,2,'',1,''],
  ['SWE','Stockholm',18.07,59.33,1.5,2,1,1,4,'',20,'C P'],['SWE','Gothenburg',11.97,57.71,1,1,0,1,4,'',10,'P'],['SWE','Skåne',13.0,55.6,1,1,0,0,4,'',5,'P'],['SWE','Kiruna',20.22,67.86,0.2,0,0,0,2,'S34',3,''],['SWE','Luleå',22.15,65.58,0.3,0,0,0,2,'',1,'P'],['SWE','Sundsvall',17.3,62.4,0.6,0,0,0,2,'',1,'P'],['SWE','Jämtland',14.64,63.18,0.3,0,0,0,1,'',1,''],['SWE','Värmland',13.5,59.4,0.5,0,1,0,3,'',1,''],['SWE','Jönköping',14.16,57.78,0.8,0,0,0,3,'',1,''],['SWE','Gotland',18.3,57.6,0.1,0,0,0,2,'',1,'P'],['SWE','Dalarna',15.6,60.6,0.5,0,0,0,2,'S11',1,''],
  ['POR','Lisbon',-9.14,38.72,2,1,0,1,3,'',20,'C P'],['POR','Porto',-8.61,41.15,2,1,0,0,3,'',5,'P'],['POR','Coimbra',-8.4,40.2,2,0,0,0,2,'T10',3,''],['POR','Évora',-7.9,38.57,0.8,0,0,0,2,'',1,''],['POR','Faro',-7.93,37.02,0.3,0,0,0,2,'',1,'P'],
  ['SPA','Madrid',-3.7,40.4,2,2,1,0,3,'',20,'C'],['SPA','Barcelona',2.17,41.39,3,2,1,1,3,'',15,'P'],['SPA','Valencia',-0.38,39.47,2.2,1,0,0,3,'',5,'P'],['SPA','Seville',-5.98,37.39,2.5,1,0,0,3,'',10,'P'],['SPA','Málaga',-4.42,36.72,2,0,0,0,2,'',3,'P'],['SPA','Cartagena',-0.99,37.6,1,0,0,1,2,'',3,'P'],['SPA','Bilbao',-2.93,43.26,1.5,1,1,0,3,'S14',10,'P'],['SPA','Asturias',-5.85,43.36,1,0,0,0,2,'S6',3,'P'],['SPA','Galicia',-8.4,43.0,2.3,0,0,1,2,'T6',3,'P'],['SPA','Valladolid',-4.72,41.65,2,0,0,0,2,'',3,''],['SPA','Zaragoza',-0.88,41.65,1.1,0,0,0,2,'',3,''],['SPA','Badajoz',-6.97,38.88,1.1,0,0,0,2,'T4',1,''],['SPA','La Mancha',-3.93,38.98,1.2,0,0,0,2,'',1,''],['SPA','Navarre',-1.64,42.81,0.4,0,0,0,2,'',1,''],['SPA','Balearics',2.65,39.57,0.4,0,0,0,2,'',1,'P'],['SPA','Spanish Morocco',-5.37,35.57,0.8,0,0,0,1,'',1,'P N'],
  ['IRE','Dublin',-6.26,53.35,1.2,1,0,0,3,'',10,'C P'],['IRE','Cork',-8.47,51.9,0.8,0,0,0,2,'',3,'P'],['IRE','Galway',-9.05,53.27,0.6,0,0,0,2,'',1,'P'],['IRE','Donegal',-8.1,54.65,0.3,0,0,0,1,'',1,'P'],
  ['UK','London',-0.12,51.5,9,6,2,2,5,'',50,'C P'],['UK','Hampshire',-1.4,50.9,2.5,1,1,2,4,'',5,'P'],['UK','Devon',-4.1,50.4,2,1,0,1,3,'',3,'P'],['UK','Wales',-3.2,51.5,2.6,1,1,0,3,'S6',3,'P'],['UK','Midlands',-1.9,52.5,6,4,3,0,5,'S6',10,''],['UK','East Anglia',1.0,52.6,1.5,1,0,0,4,'',1,'P'],['UK','Lancashire',-2.6,53.5,6.5,4,1,2,5,'',10,'P'],['UK','Yorkshire',-1.5,53.8,4.5,2,2,0,4,'S8',5,'P'],['UK','Northumbria',-1.6,54.95,2.5,1,0,2,4,'',3,'P'],['UK','Glasgow',-4.25,55.85,3.5,2,1,3,4,'',5,'P'],['UK','Edinburgh',-3.2,56.2,1.2,1,0,0,4,'',3,'P'],['UK','Highlands',-4.2,57.4,0.8,0,0,0,2,'',1,'P'],['UK','Ulster',-6.2,54.6,1.3,1,0,1,3,'',3,'P'],
  ['UK','Cairo',31.25,30.05,10,2,0,0,2,'',10,'N'],['UK','Alexandria',29.9,31.2,3,0,0,1,2,'',5,'P N'],['UK','Suez',32.4,30.8,2,0,0,0,2,'',5,'P N'],['UK','Western Desert',27.25,31.35,0.1,0,0,0,1,'',3,'P N'],['UK','Sinai',33.8,30.0,0.1,0,0,0,1,'',1,'N'],['UK','Jerusalem',35.2,31.8,1.3,0,0,0,2,'',3,'P N'],['UK','Transjordan',35.9,31.95,0.4,0,0,0,1,'',1,'N'],['UK','Malta',14.45,35.9,0.25,0,0,1,2,'',5,'P N F2'],['UK','Cyprus',33.4,35.15,0.35,0,0,0,2,'',1,'P N'],
  ['FRA','Paris',2.35,48.85,6,5,2,0,5,'',40,'C'],['FRA','Nord',3.06,50.63,3.5,3,1,0,5,'S3',10,'P'],['FRA','Picardy',2.3,49.9,1.5,1,0,0,4,'',3,'P'],['FRA','Normandy',1.1,49.4,2.5,1,0,1,4,'',5,'P'],['FRA','Brittany',-3.5,48.2,2.5,1,0,2,3,'',5,'P'],['FRA','Loire',-1.55,47.2,2,1,0,1,4,'',3,'P'],['FRA','Lorraine',6.2,48.8,2,1,2,0,4,'S20',5,'F4'],['FRA','Alsace',7.75,48.6,1.2,1,1,0,4,'',5,'F4'],['FRA','Champagne',4.0,49.25,1.2,1,0,0,4,'',3,'F1'],['FRA','French Ardennes',4.9,49.75,0.5,0,0,0,3,'',1,''],['FRA','Burgundy',5.0,47.3,1.5,1,1,0,4,'',3,''],['FRA','Lyon',4.85,45.75,3,2,2,0,4,'',10,''],['FRA','Provence',5.4,43.3,2.5,2,0,2,4,'',10,'P'],['FRA','Toulouse',1.45,43.6,2.5,1,1,0,3,'A4',5,''],['FRA','Bordeaux',-0.6,44.85,2.5,1,1,0,4,'',5,'P'],['FRA','Orléans',1.9,47.9,1.5,1,0,0,4,'',3,''],['FRA','Limousin',1.25,45.85,1.2,1,0,0,3,'',1,''],['FRA','Auvergne',3.1,45.8,1.2,0,1,0,3,'A4',1,''],['FRA','Savoy',6.2,45.4,1,0,0,0,3,'',1,'F2'],['FRA','Corsica',9.0,42.0,0.3,0,0,0,2,'',1,'P'],
  ['FRA','Algiers',3.05,36.75,4,1,0,0,2,'S6',5,'P N'],['FRA','Oran',-0.6,35.7,2,0,0,0,2,'',3,'P N'],['FRA','Constantine',6.6,36.35,2,0,0,0,2,'S3',3,'P N'],['FRA','Tunis',10.2,36.8,2,0,0,0,2,'',3,'P N'],['FRA','Gabès',10.1,33.9,0.6,0,0,0,1,'',1,'P N F2'],['FRA','Casablanca',-7.6,33.6,4,1,0,0,2,'',3,'P N'],['FRA','Fez',-5.0,34.0,2,0,0,0,1,'',1,'N'],['FRA','Marrakesh',-8.0,31.6,1.5,0,0,0,1,'',1,'N'],['FRA','Sahara',3.0,31.5,0.3,0,0,0,1,'',1,'N'],['FRA','Damascus',36.3,33.5,1.5,0,0,0,2,'',3,'N'],['FRA','Beirut',35.5,33.9,0.8,0,0,0,2,'',3,'P N'],['FRA','Aleppo',37.15,36.2,1.2,0,0,0,2,'',3,'N'],['FRA','Deir ez-Zor',40.15,35.33,0.3,0,0,0,1,'',1,'N'],
  ['ITA','Rome',12.5,41.9,3,2,1,0,4,'',30,'C P'],['ITA','Lombardy',9.2,45.45,6,4,2,0,5,'',15,''],['ITA','Piedmont',7.7,45.05,3.5,2,2,0,4,'',10,'F2'],['ITA','Liguria',8.95,44.4,1.5,1,0,2,4,'',5,'P'],['ITA','Veneto',12.3,45.45,4,1,1,1,4,'',10,'P'],['ITA','Trieste',13.8,45.65,1,1,0,1,4,'A4',3,'P'],['ITA','Emilia',11.35,44.5,3.3,1,1,0,4,'',5,''],['ITA','Tuscany',11.25,43.77,3,1,1,0,4,'',5,'P'],['ITA','Marche',13.5,43.6,1.5,0,0,0,3,'',1,'P'],['ITA','Abruzzo',14.2,42.4,1.5,0,0,0,3,'',1,'P'],['ITA','Naples',14.25,40.85,4,2,1,2,4,'',10,'P'],['ITA','Apulia',16.9,41.1,2.5,1,0,1,3,'',3,'P'],['ITA','Calabria',16.2,38.9,1.8,0,0,0,2,'',1,'P'],['ITA','Palermo',13.35,38.1,2.5,1,0,0,3,'',5,'P'],['ITA','Catania',15.1,37.5,1.5,0,0,0,3,'',3,'P'],['ITA','Sardinia',9.1,39.5,1,0,0,0,2,'A2',3,'P'],['ITA','Trentino',11.1,46.5,0.7,0,0,0,3,'',1,'F2'],
  ['ITA','Tripoli',13.2,32.9,0.6,0,0,0,2,'',3,'P N'],['ITA','Cyrenaica',20.1,32.1,0.3,0,0,0,1,'',3,'P N'],['ITA','Tobruk',23.95,32.07,0.05,0,0,0,1,'',3,'P N F1'],['ITA','Sirte',16.6,31.2,0.1,0,0,0,1,'',1,'P N'],['ITA','Fezzan',14.0,30.0,0.05,0,0,0,0,'',0,'N'],
  ['TUR','Ankara',32.85,39.93,1.5,1,1,0,2,'',20,'C'],['TUR','Istanbul',28.98,41.01,2,2,0,1,3,'',30,'P F2'],['TUR','Edirne',26.55,41.68,0.6,0,0,0,2,'',3,'F1'],['TUR','Izmir',27.14,38.42,1.5,1,0,0,2,'',10,'P'],['TUR','Bursa',29.06,40.18,1.2,0,0,0,2,'',3,'P'],['TUR','Konya',32.48,37.87,1.2,0,0,0,1,'',3,''],['TUR','Adana',35.32,37.0,1,0,0,0,2,'',3,'P'],['TUR','Antalya',30.7,36.9,0.5,0,0,0,1,'',1,'P'],['TUR','Samsun',36.33,41.29,1.5,0,0,0,2,'',3,'P'],['TUR','Trabzon',39.72,41.0,1,0,0,0,1,'',3,'P'],['TUR','Erzurum',41.27,39.9,0.8,0,0,0,1,'',5,'F2'],['TUR','Sivas',37.0,39.75,1.2,0,0,0,1,'C4',1,''],['TUR','Elazığ',39.2,38.6,0.8,0,0,0,1,'C12',1,''],['TUR','Diyarbakır',40.2,37.9,0.6,0,0,0,1,'',3,''],['TUR','Eskişehir',30.52,39.78,0.8,0,1,0,2,'',1,''],['TUR','Zonguldak',31.79,41.45,0.6,0,0,0,2,'S6',1,'P'],['TUR','Van',43.4,38.5,0.4,0,0,0,1,'',1,''],
  ['IRQ','Baghdad',44.37,33.31,2,1,0,0,2,'',10,'C'],['IRQ','Mosul',43.5,35.8,1,0,0,0,1,'O24',5,''],['IRQ','Basra',47.8,30.5,1,0,0,0,1,'O8',3,'P'],
  ['PER','Tehran',50.6,35.8,3,1,0,0,2,'',20,'C'],['PER','Tabriz',46.3,38.08,2,0,0,0,1,'',5,''],['PER','Abadan',48.3,30.35,1,0,0,0,1,'O40',10,'P'],['PER','Kermanshah',47.07,34.31,1,0,0,0,1,'',1,''],['PER','Arak',49.7,34.1,1.5,0,0,0,1,'',1,''],['PER','Rasht',49.6,37.28,1,0,0,0,1,'',1,''],
  ['SAU','Al-Jawf',39.9,29.8,0.3,0,0,0,1,'',5,'C'],
  ['GER','Berlin',13.4,52.5,8,6,3,0,5,'',30,'C'],['GER','Pomerania',14.55,53.4,2.5,1,1,1,4,'',5,'P'],['GER','East Prussia',20.5,54.7,2.5,1,0,1,3,'',10,'P'],['GER','Silesia',17.0,51.1,4.5,3,1,0,4,'S8',10,''],['GER','Saxony',13.7,51.05,5.5,4,2,0,5,'',10,''],['GER','Bavaria',11.6,48.15,6,3,2,0,4,'',15,''],['GER','Franconia',11.1,49.45,3,2,1,0,4,'',5,''],['GER','Württemberg',9.2,48.8,3,2,1,0,4,'',5,''],['GER','Baden',8.4,49.0,2.5,1,1,0,4,'',3,''],['GER','Saarland',7.0,49.25,1.5,1,1,0,4,'S6',3,'D'],['GER','Rhineland',6.95,50.95,7,3,1,0,5,'',15,'D'],['GER','Ruhr',7.0,51.6,6,3,3,0,5,'S17',15,''],['GER','Hanover',9.7,52.4,4,2,1,0,4,'O2',5,''],['GER','Hamburg',10.0,53.55,2.5,2,0,3,5,'',10,'P'],['GER','Schleswig-Holstein',10.1,54.3,1.6,1,0,1,4,'',3,'P'],['GER','Mecklenburg',12.1,54.0,1,0,1,0,3,'',1,'P'],['GER','Hesse',8.7,50.1,3.5,2,1,0,5,'',5,''],['GER','Thuringia',11.0,51.0,2,1,1,0,4,'A2',3,''],['GER','Weser-Ems',8.8,53.1,1.5,1,0,1,4,'',3,'P'],['GER','Magdeburg',11.6,52.1,2.5,1,1,0,4,'A2',3,''],
  ['SOV','Moscow',37.6,55.75,9,6,4,0,4,'',50,'C'],['SOV','Leningrad',30.3,59.95,5,4,3,2,4,'',30,'P'],['SOV','Murmansk',33.1,68.95,0.3,0,0,1,2,'',5,'P'],['SOV','Arkhangelsk',40.5,64.55,1,0,0,0,2,'',3,'P'],['SOV','Karelia',34.35,61.8,0.5,0,0,0,1,'',1,''],['SOV','Vologda',39.9,59.2,1.5,1,0,0,2,'',1,''],['SOV','Kalinin',35.9,56.85,2,1,0,0,3,'',3,''],['SOV','Novgorod',31.3,58.5,1.5,0,0,0,2,'',3,''],['SOV','Pskov',28.3,57.8,1,0,0,0,2,'',1,''],['SOV','Smolensk',32.05,54.8,2.5,1,0,0,3,'',10,''],['SOV','Minsk',27.55,53.9,5,2,1,0,3,'',10,''],['SOV','Vitebsk',30.2,55.2,1.5,0,0,0,3,'',3,''],['SOV','Gomel',31.0,52.45,1.5,0,0,0,2,'',3,''],['SOV','Kiev',30.5,50.45,5,3,2,0,4,'',30,''],['SOV','Zhitomir',28.65,50.25,2,0,0,0,3,'',3,''],['SOV','Vinnitsa',28.45,49.25,2.5,0,0,0,3,'',3,''],['SOV','Odessa',30.73,46.48,2.5,1,0,1,3,'',10,'P'],['SOV','Nikolaev',32.0,46.95,1.2,1,0,2,3,'',5,'P'],['SOV','Dnepropetrovsk',35.0,48.45,3,2,2,0,3,'S11',5,''],['SOV','Krivoy Rog',33.4,47.9,1,0,1,0,3,'S17',3,''],['SOV','Zaporozhye',35.15,47.85,1,1,0,0,3,'A6',3,''],['SOV','Stalino',37.8,48.0,4,2,3,0,3,'S11',10,''],['SOV','Kharkov',36.25,50.0,3.5,2,3,0,4,'',15,''],['SOV','Poltava',34.55,49.6,2,0,0,0,3,'',3,''],['SOV','Chernigov',31.3,51.5,1.8,0,0,0,2,'',1,''],['SOV','Crimea',33.8,44.95,1,0,0,1,3,'',10,'P'],['SOV','Bryansk',34.35,53.25,1.5,1,0,0,2,'',3,''],['SOV','Orel',36.1,52.95,1.5,0,0,0,3,'',3,''],['SOV','Kursk',36.2,51.75,2.5,0,1,0,3,'S6',5,''],['SOV','Voronezh',39.2,51.65,3,1,1,0,3,'',5,''],['SOV','Tula',37.6,54.2,2,1,2,0,3,'',5,''],['SOV','Ryazan',39.7,54.6,2,1,0,0,3,'',3,''],['SOV','Yaroslavl',39.9,57.6,2,2,1,0,3,'',3,''],['SOV','Ivanovo',41.0,57.0,1.5,2,0,0,3,'',3,''],['SOV','Gorky',44.0,56.3,3,3,3,0,3,'',15,''],['SOV','Kazan',49.1,55.8,2.5,2,2,0,2,'',10,''],['SOV','Kuibyshev',50.1,53.2,2,2,1,0,2,'',10,''],['SOV','Saratov',46.0,51.55,2,1,1,0,2,'',5,''],['SOV','Penza',45.0,53.2,1.5,0,0,0,2,'',1,''],['SOV','Tambov',41.45,52.7,1.5,0,0,0,2,'',1,''],['SOV','Stalingrad',44.5,48.7,1.5,2,2,0,3,'',20,''],['SOV','Rostov',39.7,47.25,2,1,1,0,3,'',10,'P'],['SOV','Krasnodar',39.0,45.05,2.5,1,0,0,2,'O4',5,''],['SOV','Novorossiysk',37.8,44.7,0.3,0,0,0,2,'',3,'P'],['SOV','Stavropol',41.97,45.05,1.3,0,0,0,2,'',3,''],['SOV','Grozny',45.7,43.3,1,0,0,0,2,'O12',5,''],['SOV','Dagestan',47.5,42.98,0.9,0,0,0,1,'',1,'P'],['SOV','Tbilisi',44.8,41.7,3.5,1,1,0,2,'C4',5,''],['SOV','Batumi',41.65,41.65,1,0,0,0,2,'',3,'P'],['SOV','Yerevan',44.5,40.2,1.3,0,0,0,2,'',3,''],['SOV','Baku',49.85,40.4,3,2,0,0,3,'O40',20,'P'],['SOV','Astrakhan',48.0,46.35,0.7,0,0,0,2,'',3,'P'],['SOV','Elista',44.25,46.3,0.2,0,0,0,1,'',1,''],['SOV','Kirov',49.65,58.6,2,1,0,0,2,'',1,''],['SOV','Kotlas',46.6,61.25,0.5,0,0,0,1,'',1,''],['SOV','Kirovograd',32.25,48.5,1.5,0,0,0,3,'',1,''],['SOV','Kaluga',36.25,54.5,1.5,1,1,0,3,'',3,''],['SOV','Vyatka',47.0,57.5,1,0,0,0,1,'',1,''],
];

// rs = research slots; aggr = how readily the AI attacks; deploy = divisions placed in colonies at start
const COUNTRIES = {
  GER: { n: 'Germany', col: '#6d747c', ideo: 'fascist', major: 1, rs: 3, stab: 0.62, ws: 0.35, laws: ['limited', 'partial', 'export'], tree: 'GER', aggr: 1.3, techs: 'GER' },
  UK:  { n: 'United Kingdom', col: '#c2566a', ideo: 'democratic', major: 1, rs: 3, stab: 0.72, ws: 0.15, laws: ['volunteer', 'civilian', 'free'], tree: 'UK', aggr: 1.6, defensive: '1943-06-01', techs: 'UK', offmap: { civ: 10, mil: 3, dock: 4, pop: 15, res: 'O20 R30 C10 A6 T4 S8' }, deploy: { Cairo: 3, 'Western Desert': 2, Jerusalem: 1, Malta: 1 } },
  FRA: { n: 'France', col: '#3e63b8', ideo: 'democratic', major: 1, rs: 3, stab: 0.48, ws: 0.12, laws: ['limited', 'civilian', 'export'], tree: 'FRA', aggr: 1.8, defensive: '1943-06-01', techs: 'FRA', offmap: { civ: 2, pop: 5, res: 'R6 A2' }, deploy: { Damascus: 2, Algiers: 2, Tunis: 2, Gabès: 1, Casablanca: 1 } },
  ITA: { n: 'Italy', col: '#4f8f4c', ideo: 'fascist', major: 1, rs: 2, stab: 0.62, ws: 0.4, laws: ['limited', 'partial', 'limitedx'], tree: 'ITA', aggr: 1.4, techs: 'ITA', cautious: 1, deploy: { Tripoli: 3, Cyrenaica: 2, Tobruk: 2 } },
  SOV: { n: 'Soviet Union', col: '#8e2f2f', ideo: 'communist', major: 1, rs: 3, stab: 0.55, ws: 0.3, laws: ['limited', 'civilian', 'closed'], tree: 'SOV', aggr: 1.5, defensive: '1942-09-01', techs: 'SOV', offmap: { civ: 6, mil: 6, pop: 30, res: 'S17 A8 C10 O6' } },
  USA: { n: 'United States', col: '#3b6a9a', ideo: 'democratic', major: 1, rs: 3, stab: 0.7, ws: 0.05, laws: ['volunteer', 'civilian', 'free'], tree: 'USA', aggr: 1.4, defensive: '1943-06-01', techs: 'USA', offmapOnly: 1, offmap: { civ: 45, mil: 12, dock: 16, pop: 130, res: 'O150 R60 S84 A40 T10 C10' } },
  POL: { n: 'Poland', col: '#c2a1c9', ideo: 'neutral', rs: 2, stab: 0.55, ws: 0.4, laws: ['limited', 'civilian', 'export'], aggr: 2.2 },
  CZE: { n: 'Czechoslovakia', col: '#4aa3a2', ideo: 'democratic', rs: 2, stab: 0.6, ws: 0.3, laws: ['limited', 'civilian', 'export'], aggr: 2.5 },
  AUS: { n: 'Austria', col: '#d9d3c7', ideo: 'neutral', rs: 2, stab: 0.45, ws: 0.1, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  HUN: { n: 'Hungary', col: '#b78a58', ideo: 'neutral', rs: 2, stab: 0.55, ws: 0.3, laws: ['volunteer', 'civilian', 'export'], aggr: 1.8, cautious: 1 },
  ROM: { n: 'Romania', col: '#d8c35a', ideo: 'neutral', rs: 2, stab: 0.45, ws: 0.2, laws: ['limited', 'civilian', 'export'], aggr: 1.8, cautious: 1 },
  YUG: { n: 'Yugoslavia', col: '#6b82b3', ideo: 'neutral', rs: 2, stab: 0.4, ws: 0.2, laws: ['limited', 'civilian', 'export'], aggr: 2.5 },
  BUL: { n: 'Bulgaria', col: '#6fa86f', ideo: 'neutral', rs: 2, stab: 0.5, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 2, cautious: 1 },
  GRE: { n: 'Greece', col: '#7fc6e0', ideo: 'neutral', rs: 2, stab: 0.5, ws: 0.3, laws: ['limited', 'civilian', 'export'], aggr: 2 },
  ALB: { n: 'Albania', col: '#a0426f', ideo: 'neutral', rs: 1, stab: 0.4, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  TUR: { n: 'Turkey', col: '#b7683e', ideo: 'neutral', rs: 2, stab: 0.55, ws: 0.2, laws: ['limited', 'civilian', 'export'], aggr: 2.5 },
  SPA: { n: 'Spain', col: '#d9b44f', ideo: 'neutral', rs: 2, stab: 0.35, ws: 0.3, laws: ['limited', 'civilian', 'export'], aggr: 2.5 },
  POR: { n: 'Portugal', col: '#3f8f70', ideo: 'neutral', rs: 2, stab: 0.55, ws: 0.15, laws: ['volunteer', 'civilian', 'free'], aggr: 3, offmap: { res: 'R2' } },
  BEL: { n: 'Belgium', col: '#c9b25c', ideo: 'democratic', rs: 2, stab: 0.6, ws: 0.15, laws: ['limited', 'civilian', 'export'], aggr: 3, offmap: { res: 'R4' } },
  HOL: { n: 'Netherlands', col: '#e08b3f', ideo: 'democratic', rs: 2, stab: 0.65, ws: 0.1, laws: ['volunteer', 'civilian', 'free'], aggr: 3, offmap: { civ: 2, res: 'O24 R24' } },
  DEN: { n: 'Denmark', col: '#c46b6b', ideo: 'democratic', rs: 2, stab: 0.7, ws: 0.05, laws: ['volunteer', 'civilian', 'free'], aggr: 3 },
  NOR: { n: 'Norway', col: '#8a6c9c', ideo: 'democratic', rs: 2, stab: 0.7, ws: 0.1, laws: ['volunteer', 'civilian', 'free'], aggr: 3 },
  SWE: { n: 'Sweden', col: '#4c7cb8', ideo: 'democratic', rs: 2, stab: 0.75, ws: 0.15, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  FIN: { n: 'Finland', col: '#e9e9f2', ideo: 'democratic', rs: 2, stab: 0.65, ws: 0.4, laws: ['limited', 'civilian', 'export'], aggr: 2 },
  EST: { n: 'Estonia', col: '#5d8daa', ideo: 'neutral', rs: 1, stab: 0.55, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  LAT: { n: 'Latvia', col: '#9c5d4c', ideo: 'neutral', rs: 1, stab: 0.55, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  LIT: { n: 'Lithuania', col: '#c2c254', ideo: 'neutral', rs: 1, stab: 0.55, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  SWI: { n: 'Switzerland', col: '#d25454', ideo: 'democratic', rs: 2, stab: 0.8, ws: 0.3, laws: ['limited', 'civilian', 'export'], aggr: 3 },
  IRE: { n: 'Ireland', col: '#5ca35c', ideo: 'democratic', rs: 1, stab: 0.6, ws: 0.05, laws: ['volunteer', 'civilian', 'free'], aggr: 3 },
  IRQ: { n: 'Iraq', col: '#9c8c5c', ideo: 'neutral', rs: 1, stab: 0.4, ws: 0.2, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  PER: { n: 'Persia', col: '#5c9c8c', ideo: 'neutral', rs: 1, stab: 0.45, ws: 0.15, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
  SAU: { n: 'Saudi Arabia', col: '#7c9c4c', ideo: 'neutral', rs: 1, stab: 0.5, ws: 0.1, laws: ['volunteer', 'civilian', 'export'], aggr: 3 },
};
// National spirits at game start: [id, name, mods, until-date or null]
const START_IDEAS = {
  GER: [['wehrmacht', 'Professional Officer Corps', { org: 6, attack: 0.1, defense: 0.1 }], ['luftwaffe', 'Air Force Doctrine', { airAtk: 0.1, cas: 0.2 }]],
  FRA: [['maginot', 'Maginot Mentality', { attack: -0.15, breakthrough: -0.1, defense: 0.05 }, '1942-01-01'], ['disjointed', 'Disjointed Government', { stab: -0.1, pp: -0.3 }, '1940-06-01']],
  UK: [['royalnavy', 'Royal Navy Tradition', { navy: 0.15 }]],
  ITA: [['unprepared', 'Unprepared for War', { attack: -0.1, org: -3 }, '1942-06-01']],
  POL: [['outdated', 'Outdated Army', { attack: -0.1, breakthrough: -0.1 }]],
  USA: [['isolation', 'Isolationism', { ws: -0.2 }, '1941-12-07']],
  SOV: [['reserves', 'Vast Reserves', { mp: 0.2 }]],
};
const IDEOLOGIES = { fascist: { n: 'Fascist', col: '#5a5a62' }, democratic: { n: 'Democratic', col: '#4a7fc0' }, communist: { n: 'Communist', col: '#b03a3a' }, neutral: { n: 'Non-aligned', col: '#9a8a6a' } };

// Equipment. res = resources consumed per factory on the line per day.
const EQUIP = {
  inf: { n: 'Infantry Equipment', s: 'INF', cost: 0.5, res: { steel: 0.5 }, max: 3 },
  sup: { n: 'Support Equipment', s: 'SUP', cost: 4, res: { steel: 0.5, aluminium: 0.3 }, max: 1 },
  art: { n: 'Artillery', s: 'ART', cost: 3.5, res: { steel: 0.5, tungsten: 0.3 }, max: 3 },
  at:  { n: 'Anti-Tank Guns', s: 'AT', cost: 4, res: { steel: 0.5, tungsten: 0.5 }, max: 3 },
  aa:  { n: 'Anti-Air Guns', s: 'AA', cost: 3, res: { steel: 0.5 }, max: 2 },
  trk: { n: 'Motor Vehicles', s: 'MOT', cost: 2.5, res: { oil: 0.5, rubber: 0.5 }, max: 2 },
  lt:  { n: 'Light Tanks', s: 'LT', cost: 8, res: { steel: 1, chromium: 0.5 }, max: 2 },
  mt:  { n: 'Medium Tanks', s: 'MT', cost: 12, res: { steel: 2, chromium: 1 }, max: 3 },
  ht:  { n: 'Heavy Tanks', s: 'HT', cost: 20, res: { steel: 3, chromium: 1 }, max: 2 },
  ftr: { n: 'Fighters', s: 'FTR', cost: 22, res: { aluminium: 1, rubber: 0.5 }, max: 4, air: 1 },
  cas: { n: 'Dive Bombers', s: 'CAS', cost: 24, res: { aluminium: 1, rubber: 0.5 }, max: 2, air: 1 },
  tac: { n: 'Tactical Bombers', s: 'TAC', cost: 32, res: { aluminium: 2, rubber: 0.5 }, max: 2, air: 1 },
  cnv: { n: 'Convoys', s: 'CNV', cost: 60, res: { steel: 0.5 }, dock: 1, max: 1 },
  ss:  { n: 'Submarines', s: 'SS', cost: 450, res: { steel: 1 }, dock: 1, max: 2, ship: 1 },
  dd:  { n: 'Destroyers', s: 'DD', cost: 900, res: { steel: 2 }, dock: 1, max: 2, ship: 1 },
  cl:  { n: 'Cruisers', s: 'CL', cost: 2600, res: { steel: 3, chromium: 1 }, dock: 1, max: 2, ship: 1 },
  bb:  { n: 'Battleships', s: 'BB', cost: 9000, res: { steel: 4, chromium: 2 }, dock: 1, max: 2, ship: 1 },
};
const SHIP_POW = { dd: 1, cl: 3, bb: 12, ss: 0 };

// Battalions: per-battalion stats at equipment level 1. eqk = equipment whose tech level scales the stats.
const BATS = {
  inf: { n: 'Infantry', s: 'INF', w: 2, eq: { inf: 100 }, mp: 1000, org: 60, hp: 25, sa: 6, ha: 1, def: 22, bt: 3, ap: 4, arm: 0, hard: 0, spd: 4, sup: 0.07, eqk: 'inf', tech: 'inf1', sym: 'inf' },
  cav: { n: 'Cavalry', s: 'CAV', w: 2, eq: { inf: 120 }, mp: 1200, org: 70, hp: 25, sa: 6, ha: 1, def: 18, bt: 4, ap: 4, arm: 0, hard: 0, spd: 6, sup: 0.07, eqk: 'inf', tech: 'inf1', sym: 'cav' },
  mtn: { n: 'Mountaineers', s: 'MTN', w: 2, eq: { inf: 120, sup: 12 }, mp: 1000, org: 70, hp: 20, sa: 7, ha: 1, def: 22, bt: 4, ap: 4, arm: 0, hard: 0, spd: 4, sup: 0.08, eqk: 'inf', tech: 'mtn', sym: 'mtn', terr: { mountain: 0.3, hills: 0.15 } },
  mot: { n: 'Motorized', s: 'MOT', w: 2, eq: { inf: 100, trk: 35 }, mp: 1200, org: 60, hp: 25, sa: 6, ha: 1, def: 22, bt: 3, ap: 4, arm: 0, hard: 0.1, spd: 12, sup: 0.12, fuel: 1, eqk: 'inf', tech: 'mot1', sym: 'mot' },
  art: { n: 'Artillery', s: 'ART', w: 3, eq: { art: 12 }, mp: 500, org: 0, hp: 0.6, sa: 25, ha: 2, def: 10, bt: 6, ap: 5, arm: 0, hard: 0, spd: 4, sup: 0.15, eqk: 'art', tech: 'art1', sym: 'art' },
  atk: { n: 'Anti-Tank', s: 'AT', w: 1, eq: { at: 12 }, mp: 500, org: 0, hp: 0.6, sa: 2, ha: 15, def: 6, bt: 1, ap: 70, arm: 0, hard: 0, spd: 4, sup: 0.1, eqk: 'at', tech: 'at1', sym: 'art' },
  aab: { n: 'Anti-Air', s: 'AA', w: 1, eq: { aa: 12 }, mp: 500, org: 0, hp: 0.6, sa: 3, ha: 7, def: 4, bt: 1, ap: 30, arm: 0, hard: 0, spd: 4, sup: 0.1, aa: 20, eqk: 'aa', tech: 'aa1', sym: 'art' },
  lt:  { n: 'Light Tanks', s: 'LT', w: 2, eq: { lt: 60 }, mp: 500, org: 10, hp: 2, sa: 18, ha: 4, def: 4, bt: 24, ap: 20, arm: 15, hard: 0.8, spd: 10, sup: 0.3, fuel: 2, eqk: 'lt', tech: 'lt1', sym: 'arm' },
  mt:  { n: 'Medium Tanks', s: 'MT', w: 2, eq: { mt: 50 }, mp: 500, org: 10, hp: 2, sa: 24, ha: 14, def: 6, bt: 32, ap: 50, arm: 45, hard: 0.9, spd: 8, sup: 0.4, fuel: 3, eqk: 'mt', tech: 'mt1', sym: 'arm' },
  ht:  { n: 'Heavy Tanks', s: 'HT', w: 2, eq: { ht: 40 }, mp: 500, org: 10, hp: 2, sa: 26, ha: 22, def: 9, bt: 36, ap: 80, arm: 80, hard: 0.95, spd: 6, sup: 0.5, fuel: 4, eqk: 'ht', tech: 'ht1', sym: 'arm' },
};
const SUPPORT = {
  eng:  { n: 'Engineers', s: 'ENG', eq: { sup: 15, inf: 30 }, mp: 300, org: 20, hp: 2, sa: 0, ha: 0, def: 4, bt: 0, tech: 'sup1', fx: { entrench: 1, river: 0.5, def: 0.05 } },
  rec:  { n: 'Recon', s: 'REC', eq: { sup: 10, inf: 20 }, mp: 200, org: 30, hp: 2, sa: 1, ha: 0, def: 2, bt: 1, tech: 'sup1', fx: { init: 0.25, speed: 0.05 } },
  sart: { n: 'Support Artillery', s: 'SART', eq: { art: 12 }, mp: 300, org: 0, hp: 0.3, sa: 12, ha: 1, def: 6, bt: 3, tech: 'art1', eqk: 'art' },
  log:  { n: 'Logistics', s: 'LOG', eq: { sup: 10, trk: 10 }, mp: 300, org: 10, hp: 2, sa: 0, ha: 0, def: 1, bt: 0, tech: 'log', fx: { supply: -0.2 } },
  saa:  { n: 'Support Anti-Air', s: 'SAA', eq: { aa: 8 }, mp: 300, org: 0, hp: 0.3, sa: 1, ha: 2, def: 2, bt: 0, aa: 10, tech: 'aa1', eqk: 'aa' },
  sat:  { n: 'Support Anti-Tank', s: 'SAT', eq: { at: 8 }, mp: 300, org: 0, hp: 0.3, sa: 0, ha: 8, def: 3, bt: 0, ap: 60, tech: 'at1', eqk: 'at' },
};

// Techs: [id, name, cat, year, cost(days), req, effects]
const TECH_CATS = { inf: 'Infantry', art: 'Artillery', arm: 'Armor', air: 'Air', nav: 'Naval', ind: 'Industry', elec: 'Electronics', land: 'Land Doctrine', aird: 'Air Doctrine' };
const TECH_LIST = [
  ['inf1', 'Infantry Weapons I', 'inf', 1918, 50, [], { eq: { inf: 1 } }],
  ['inf2', 'Infantry Weapons II', 'inf', 1939, 150, ['inf1'], { eq: { inf: 2 } }],
  ['inf3', 'Infantry Weapons III', 'inf', 1942, 180, ['inf2'], { eq: { inf: 3 } }],
  ['sup1', 'Support Companies', 'inf', 1934, 80, ['inf1'], { eq: { sup: 1 } }],
  ['log', 'Logistics Company', 'inf', 1937, 100, ['sup1'], {}],
  ['mot1', 'Motorization', 'inf', 1936, 100, ['inf1'], { eq: { trk: 1 } }],
  ['mot2', 'Improved Motor Transport', 'inf', 1940, 140, ['mot1'], { eq: { trk: 2 }, mods: { speed: 0.05 } }],
  ['mtn', 'Mountain Warfare', 'inf', 1936, 90, ['inf1'], {}],
  ['art1', 'Field Artillery I', 'art', 1934, 60, [], { eq: { art: 1 } }],
  ['art2', 'Field Artillery II', 'art', 1938, 140, ['art1'], { eq: { art: 2 } }],
  ['art3', 'Field Artillery III', 'art', 1941, 170, ['art2'], { eq: { art: 3 } }],
  ['rkt', 'Rocket Artillery', 'art', 1940, 150, ['art2'], { mods: { artSA: 0.1 } }],
  ['at1', 'Anti-Tank Guns I', 'art', 1936, 100, ['art1'], { eq: { at: 1 } }],
  ['at2', 'Anti-Tank Guns II', 'art', 1940, 150, ['at1'], { eq: { at: 2 } }],
  ['at3', 'Anti-Tank Guns III', 'art', 1943, 180, ['at2'], { eq: { at: 3 } }],
  ['aa1', 'Anti-Air Guns I', 'art', 1934, 80, ['art1'], { eq: { aa: 1 } }],
  ['aa2', 'Anti-Air Guns II', 'art', 1940, 140, ['aa1'], { eq: { aa: 2 } }],
  ['lt1', 'Light Tanks I', 'arm', 1934, 90, [], { eq: { lt: 1 } }],
  ['lt2', 'Light Tanks II', 'arm', 1937, 130, ['lt1'], { eq: { lt: 2 } }],
  ['mt1', 'Medium Tanks I', 'arm', 1939, 160, ['lt1'], { eq: { mt: 1 } }],
  ['mt2', 'Medium Tanks II', 'arm', 1941, 180, ['mt1'], { eq: { mt: 2 } }],
  ['mt3', 'Medium Tanks III', 'arm', 1943, 200, ['mt2'], { eq: { mt: 3 } }],
  ['ht1', 'Heavy Tanks I', 'arm', 1940, 170, ['mt1'], { eq: { ht: 1 } }],
  ['ht2', 'Heavy Tanks II', 'arm', 1943, 200, ['ht1'], { eq: { ht: 2 } }],
  ['ftr1', 'Biplane Fighters', 'air', 1933, 60, [], { eq: { ftr: 1 } }],
  ['ftr2', 'Monoplane Fighters', 'air', 1936, 120, ['ftr1'], { eq: { ftr: 2 } }],
  ['ftr3', 'Advanced Fighters', 'air', 1940, 160, ['ftr2'], { eq: { ftr: 3 } }],
  ['ftr4', 'Jet Fighters', 'air', 1944, 220, ['ftr3'], { eq: { ftr: 4 } }],
  ['cas1', 'Dive Bombers I', 'air', 1936, 120, ['ftr1'], { eq: { cas: 1 } }],
  ['cas2', 'Dive Bombers II', 'air', 1940, 150, ['cas1'], { eq: { cas: 2 } }],
  ['tac1', 'Tactical Bombers I', 'air', 1936, 120, ['ftr1'], { eq: { tac: 1 } }],
  ['tac2', 'Tactical Bombers II', 'air', 1940, 150, ['tac1'], { eq: { tac: 2 } }],
  ['dd1', 'Destroyers I', 'nav', 1922, 60, [], { eq: { dd: 1, cnv: 1 } }],
  ['dd2', 'Destroyers II', 'nav', 1940, 150, ['dd1'], { eq: { dd: 2 } }],
  ['ss1', 'Submarines I', 'nav', 1922, 60, [], { eq: { ss: 1 } }],
  ['ss2', 'Submarines II', 'nav', 1940, 140, ['ss1'], { eq: { ss: 2 } }],
  ['cl1', 'Cruisers I', 'nav', 1922, 70, ['dd1'], { eq: { cl: 1 } }],
  ['cl2', 'Cruisers II', 'nav', 1940, 160, ['cl1'], { eq: { cl: 2 } }],
  ['bb1', 'Battleships I', 'nav', 1922, 80, ['cl1'], { eq: { bb: 1 } }],
  ['bb2', 'Battleships II', 'nav', 1940, 180, ['bb1'], { eq: { bb: 2 } }],
  ['landing', 'Landing Craft', 'nav', 1939, 140, ['dd1'], { mods: { invasion: 8 } }],
  ['amphib', 'Amphibious Doctrine', 'nav', 1942, 180, ['landing'], { mods: { invasion: 12, invPen: 0.25 } }],
  ['con1', 'Construction Techniques I', 'ind', 1936, 100, [], { mods: { construction: 0.1 } }],
  ['con2', 'Construction Techniques II', 'ind', 1938, 130, ['con1'], { mods: { construction: 0.1 } }],
  ['con3', 'Construction Techniques III', 'ind', 1941, 160, ['con2'], { mods: { construction: 0.1 } }],
  ['prod1', 'Assembly Lines I', 'ind', 1936, 120, [], { mods: { factory: 0.1 } }],
  ['prod2', 'Assembly Lines II', 'ind', 1939, 150, ['prod1'], { mods: { factory: 0.1 } }],
  ['prod3', 'Assembly Lines III', 'ind', 1942, 180, ['prod2'], { mods: { factory: 0.1 } }],
  ['eff1', 'Production Efficiency I', 'ind', 1937, 110, ['prod1'], { mods: { effCap: 0.1, effGrowth: 0.1 } }],
  ['eff2', 'Production Efficiency II', 'ind', 1940, 150, ['eff1'], { mods: { effCap: 0.1, effGrowth: 0.1 } }],
  ['synth', 'Synthetic Fuels', 'ind', 1937, 120, ['con1'], {}],
  ['exc1', 'Excavation I', 'ind', 1937, 100, [], { mods: { resources: 0.1 } }],
  ['exc2', 'Excavation II', 'ind', 1940, 140, ['exc1'], { mods: { resources: 0.1 } }],
  ['radio', 'Military Radio', 'elec', 1936, 100, [], { mods: { org: 3 } }],
  ['radar', 'Radar', 'elec', 1939, 150, ['radio'], { mods: { airDef: 0.15 } }],
  ['comp', 'Computing Machines', 'elec', 1940, 160, ['radio'], { mods: { research: 0.05 } }],
  ['crypt', 'Codebreaking', 'elec', 1941, 170, ['comp'], { mods: { attack: 0.03, defense: 0.03 } }],
  ['d_man1', 'Mobile Warfare', 'land', 1936, 120, [], { mods: { mobSA: 0.1, mobOrg: 5 }, ex: ['d_fire1', 'd_mass1'] }],
  ['d_man2', 'Armored Spearhead', 'land', 1938, 150, ['d_man1'], { mods: { mobSA: 0.1, breakthrough: 0.1 } }],
  ['d_man3', 'Deep Penetration', 'land', 1940, 180, ['d_man2'], { mods: { speed: 0.1, mobOrg: 5 } }],
  ['d_fire1', 'Superior Firepower', 'land', 1936, 120, [], { mods: { artSA: 0.1, entrench: 1 }, ex: ['d_man1', 'd_mass1'] }],
  ['d_fire2', 'Integrated Firepower', 'land', 1938, 150, ['d_fire1'], { mods: { artSA: 0.1, defense: 0.05 } }],
  ['d_fire3', 'Overwhelming Fire', 'land', 1940, 180, ['d_fire2'], { mods: { artSA: 0.1, entrench: 1, defense: 0.05 } }],
  ['d_mass1', 'Mass Assault', 'land', 1936, 120, [], { mods: { infOrg: 5, reinforce: 0.2 }, ex: ['d_man1', 'd_fire1'] }],
  ['d_mass2', 'Echeloned Defense', 'land', 1938, 150, ['d_mass1'], { mods: { defense: 0.1, mp: 0.1 } }],
  ['d_mass3', 'Deep Battle', 'land', 1940, 180, ['d_mass2'], { mods: { infOrg: 5, attack: 0.05, breakthrough: 0.05 } }],
  ['a_sup1', 'Air Superiority', 'aird', 1936, 120, [], { mods: { airAtk: 0.15 }, ex: ['a_cas1'] }],
  ['a_sup2', 'Fighter Sweeps', 'aird', 1939, 150, ['a_sup1'], { mods: { airAtk: 0.15, airDef: 0.1 } }],
  ['a_cas1', 'Battlefield Support', 'aird', 1936, 120, [], { mods: { cas: 0.2, airBonus: 0.05 }, ex: ['a_sup1'] }],
  ['a_cas2', 'Combined Air-Ground Ops', 'aird', 1939, 150, ['a_cas1'], { mods: { cas: 0.2, airBonus: 0.05 } }],
];
const TECHS = {};
for (const [id, n, cat, year, cost, req, eff] of TECH_LIST) TECHS[id] = { id, n, cat, year, cost, req, eff };
const TECH_SETS = {
  base: ['inf1', 'art1', 'sup1', 'ftr1', 'dd1', 'ss1'],
  major: ['inf1', 'art1', 'sup1', 'ftr1', 'dd1', 'ss1', 'cl1', 'bb1', 'lt1', 'aa1', 'mot1'],
  GER: ['ftr2', 'cas1', 'tac1', 'radio', 'mtn'], SOV: ['ftr2', 'tac1', 'lt2'], UK: ['tac1', 'radio'], FRA: ['tac1', 'at1'], ITA: ['mtn', 'tac1'], USA: ['tac1', 'radio'],
  y1939: ['inf2', 'art2', 'lt2', 'at1', 'con1', 'con2', 'prod1', 'eff1', 'radio', 'ftr2', 'cas1', 'tac1', 'log', 'exc1'],
  y1939major: ['mt1', 'prod2', 'aa1', 'mot1', 'cl1', 'bb1'],
  y1939doct: { GER: ['d_man1', 'd_man2', 'a_cas1', 'synth', 'radar'], UK: ['d_fire1', 'radar', 'a_sup1', 'landing'], FRA: ['d_fire1', 'd_fire2'], SOV: ['d_mass1', 'd_mass2'], ITA: ['d_mass1'], USA: ['d_fire1'] },
};

const LAWS = {
  conscription: [
    { id: 'volunteer', n: 'Volunteer Only', mp: 0.015 },
    { id: 'limited', n: 'Limited Conscription', mp: 0.025 },
    { id: 'extensive', n: 'Extensive Conscription', mp: 0.05, ws: 0.25, mods: { factory: -0.03 } },
    { id: 'service', n: 'Service by Requirement', mp: 0.08, ws: 0.5, war: 1, mods: { factory: -0.07 } },
    { id: 'alladults', n: 'All Adults Serve', mp: 0.12, ws: 0.75, war: 1, mods: { factory: -0.15 } },
  ],
  economy: [
    { id: 'civilian', n: 'Civilian Economy', cg: 0.35, mods: { milBuild: -0.3 } },
    { id: 'early', n: 'Early Mobilization', cg: 0.3, mods: { milBuild: -0.1 } },
    { id: 'partial', n: 'Partial Mobilization', cg: 0.25, ws: 0.15 },
    { id: 'war', n: 'War Economy', cg: 0.18, ws: 0.3, warOr: 0.6, mods: { milBuild: 0.1 } },
    { id: 'total', n: 'Total Mobilization', cg: 0.1, ws: 0.6, war: 1, mods: { milBuild: 0.2, stab: -0.1 } },
  ],
  trade: [
    { id: 'free', n: 'Free Trade', exp: 0.5, mods: { research: 0.05, construction: 0.1, factory: 0.05 } },
    { id: 'export', n: 'Export Focus', exp: 0.25, mods: { research: 0.03, construction: 0.05 } },
    { id: 'limitedx', n: 'Limited Exports', exp: 0.12 },
    { id: 'closed', n: 'Closed Economy', exp: 0, mods: { resources: 0.1 } },
  ],
};

const ADVISORS = {
  political: [
    { id: 'propagandist', n: 'Propaganda Minister', mods: { ws: 0.1 } },
    { id: 'organizer', n: 'Party Organizer', mods: { pp: 0.25 } },
    { id: 'security', n: 'Security Chief', mods: { stab: 0.1 } },
  ],
  army: [
    { id: 'offensive', n: 'Offensive Planner', mods: { attack: 0.05 } },
    { id: 'defensive', n: 'Defensive Strategist', mods: { defense: 0.1 } },
    { id: 'maneuver', n: 'Maneuver Expert', mods: { speed: 0.05, breakthrough: 0.05 } },
    { id: 'logistician', n: 'Logistics Chief', mods: { supply: -0.1, reinforce: 0.1 } },
  ],
  industry: [
    { id: 'builder', n: 'Construction Concern', mods: { construction: 0.1 } },
    { id: 'armaments', n: 'Armaments Concern', mods: { factory: 0.05, effCap: 0.05 } },
    { id: 'mining', n: 'Mining Concern', mods: { resources: 0.15 } },
  ],
  theorist: [
    { id: 'scientist', n: 'Chief Scientist', mods: { research: 0.06 } },
    { id: 'armytheo', n: 'Army Theorist', mods: { org: 3, training: -0.1 } },
    { id: 'airtheo', n: 'Air Theorist', mods: { airAtk: 0.1 } },
  ],
};

const DECISIONS = [
  { id: 'propaganda', n: 'War Propaganda', pp: 50, cd: 120, desc: '+5% war support', eff: [['ws', 0.05]] },
  { id: 'stability', n: 'Stability Campaign', pp: 50, cd: 120, desc: '+5% stability', eff: [['stab', 0.05]] },
  { id: 'reserves', n: 'Mobilize Reserves', pp: 75, cd: 365, war: 1, desc: '+0.5% of population as manpower', eff: [['mpPct', 0.005]] },
  { id: 'rail', n: 'Rail Expansion', pp: 60, cd: 180, desc: '+1 infrastructure in 3 states', eff: [['infra', 3]] },
  { id: 'scrap', n: 'Scrap Metal Drive', pp: 40, cd: 180, desc: '+400 infantry equipment', eff: [['eq', 'inf', 400]] },
  { id: 'evacuate', n: 'Evacuate Industry', pp: 50, cd: 9999, war: 1, only: 'SOV', desc: 'Move half the factories from threatened states beyond the Urals', eff: [['evacuate']] },
  { id: 'lendlease', n: 'Lend-Lease Shipment', pp: 25, cd: 30, desc: 'Ship 10% of stockpiles to the weakest friendly major at war', flag: 'lendlease', eff: [['lendlease']] },
];

// Division template presets. AI picks the best one it can build.
const TEMPLATE_PRESETS = {
  inf: { n: 'Infantry Division', bats: ['inf', 'inf', 'inf', 'inf', 'inf', 'inf', 'art', 'art'], sup: [] },
  inf2: { n: 'Infantry Division II', bats: ['inf', 'inf', 'inf', 'inf', 'inf', 'inf', 'inf', 'art', 'art'], sup: ['eng', 'rec', 'sart'] },
  light: { n: 'Infantry Brigade', bats: ['inf', 'inf', 'inf', 'inf', 'inf', 'inf', 'art'], sup: [] },
  cav: { n: 'Cavalry Division', bats: ['cav', 'cav', 'cav', 'cav'], sup: [] },
  mtn: { n: 'Mountain Division', bats: ['mtn', 'mtn', 'mtn', 'mtn', 'mtn', 'mtn'], sup: ['eng', 'sart'] },
  ptz: { n: 'Panzer Division', bats: ['lt', 'lt', 'lt', 'mot', 'mot', 'mot'], sup: ['rec'] },
  arm: { n: 'Armored Division', bats: ['mt', 'mt', 'mt', 'mt', 'mot', 'mot', 'mot', 'mot'], sup: ['rec', 'eng', 'sart'] },
  mot: { n: 'Motorized Division', bats: ['mot', 'mot', 'mot', 'mot', 'mot', 'mot'], sup: ['rec', 'sart', 'eng'] },
};

// Divisions at the start: [preset, count] per country (1936 / 1939). Unlisted = 6 infantry.
const START_ARMY = {
  1936: { GER: [['inf', 30], ['ptz', 3]], UK: [['inf', 18]], FRA: [['inf', 44]], ITA: [['inf', 38], ['mtn', 4]], SOV: [['inf', 72], ['cav', 10], ['ptz', 4]], USA: [['inf', 8]], POL: [['inf', 26], ['cav', 4]], CZE: [['inf', 14]], ROM: [['inf', 16], ['cav', 2]], YUG: [['inf', 14]], HUN: [['inf', 6]], AUS: [['light', 5]], BUL: [['light', 6]], GRE: [['inf', 10]], TUR: [['inf', 16], ['cav', 2]], SPA: [['inf', 12]], POR: [['light', 5]], BEL: [['inf', 10]], HOL: [['light', 6]], DEN: [['light', 2]], NOR: [['light', 3]], SWE: [['inf', 6]], FIN: [['inf', 8]], EST: [['light', 2]], LAT: [['light', 2]], LIT: [['light', 3]], SWI: [['inf', 6]], IRE: [['light', 2]], IRQ: [['light', 3]], PER: [['light', 6]], SAU: [['light', 2]], ALB: [['light', 1]] },
  1939: { GER: [['inf', 84], ['ptz', 6], ['mot', 4], ['mtn', 3]], UK: [['inf', 26]], FRA: [['inf', 76], ['mot', 4]], ITA: [['inf', 50], ['mtn', 6]], SOV: [['inf', 110], ['cav', 16], ['ptz', 10]], USA: [['inf', 12]], POL: [['inf', 36], ['cav', 6]], ROM: [['inf', 22], ['cav', 2]], YUG: [['inf', 18]], HUN: [['inf', 12]], BUL: [['inf', 8]], GRE: [['inf', 14]], TUR: [['inf', 20], ['cav', 2]], SPA: [['inf', 16]], POR: [['light', 5]], BEL: [['inf', 14]], HOL: [['light', 8]], DEN: [['light', 2]], NOR: [['light', 4]], SWE: [['inf', 8]], FIN: [['inf', 12]], EST: [['light', 2]], LAT: [['light', 2]], LIT: [['light', 3]], SWI: [['inf', 8]], IRE: [['light', 2]], IRQ: [['light', 3]], PER: [['light', 6]], SAU: [['light', 2]], ALB: [] },
};
const START_AIR = { GER: { ftr: 300, cas: 120, tac: 150 }, UK: { ftr: 260, tac: 150 }, FRA: { ftr: 300, tac: 100 }, ITA: { ftr: 250, cas: 40, tac: 120 }, SOV: { ftr: 500, cas: 100, tac: 200 }, USA: { ftr: 300, tac: 100 }, POL: { ftr: 150, tac: 40 }, CZE: { ftr: 100 }, ROM: { ftr: 60 }, YUG: { ftr: 60 }, TUR: { ftr: 60 }, SPA: { ftr: 60 }, SWE: { ftr: 50 }, BEL: { ftr: 40 }, HOL: { ftr: 40 }, FIN: { ftr: 30 }, GRE: { ftr: 30 }, HUN: { ftr: 30 } };
const START_NAVY = { UK: { bb: 15, cl: 50, dd: 150, ss: 50, cnv: 600 }, FRA: { bb: 6, cl: 16, dd: 60, ss: 70, cnv: 200 }, ITA: { bb: 4, cl: 20, dd: 80, ss: 80, cnv: 160 }, GER: { bb: 3, cl: 6, dd: 20, ss: 30, cnv: 120 }, SOV: { bb: 3, cl: 5, dd: 40, ss: 100, cnv: 60 }, USA: { bb: 15, cl: 35, dd: 150, ss: 80, cnv: 500 }, SPA: { cl: 4, dd: 12, ss: 6, cnv: 40 }, TUR: { bb: 1, dd: 8, ss: 5, cnv: 30 }, GRE: { dd: 10, ss: 6, cnv: 30 }, HOL: { cl: 4, dd: 8, ss: 15, cnv: 80 }, SWE: { cl: 2, dd: 12, ss: 10, cnv: 40 }, NOR: { dd: 6, ss: 6, cnv: 60 }, YUG: { dd: 4, ss: 4, cnv: 10 }, ROM: { dd: 4, ss: 1, cnv: 10 }, POL: { dd: 4, ss: 5, cnv: 10 }, POR: { dd: 6, ss: 3, cnv: 30 }, DEN: { dd: 4, cnv: 20 }, FIN: { ss: 5, cnv: 10 } };
// Home sea zone for each navy (by name) — split as [zone, share]
const NAVY_BASES = { UK: [['North Sea', 0.5], ['Eastern Mediterranean', 0.3], ['Western Approaches', 0.2]], FRA: [['Bay of Biscay', 0.5], ['Western Mediterranean', 0.5]], ITA: [['Tyrrhenian Sea', 0.6], ['Ionian Sea', 0.4]], GER: [['North Sea', 0.7], ['Baltic Sea', 0.3]], SOV: [['Baltic Sea', 0.5], ['Black Sea West', 0.5]], USA: [['North Atlantic', 1]] };

// ---------- National directives (focus trees) ----------
// eff vocabulary is applied by applyEffect() in sim.js
const atw = (a, b) => isAtWar(a, b);
const FOCUS_TREES = {
  GENERIC: [
    { id: 'g_army', n: 'Army Effort', x: 0, y: 0, eff: [['rbonus', 'inf', 0.5, 1], ['rbonus', 'art', 0.5, 1]] },
    { id: 'g_equip', n: 'Equipment Effort', x: 0, y: 1, req: ['g_army'], eff: [['eq', 'inf', 1500], ['eq', 'art', 60]] },
    { id: 'g_doct', n: 'Doctrine Effort', x: 0, y: 2, req: ['g_equip'], eff: [['rbonus', 'land', 1, 1]] },
    { id: 'g_fort', n: 'Fortification Effort', x: 0, y: 3, req: ['g_doct'], eff: [['fort', 'border', 1]] },
    { id: 'g_ind', n: 'Industrial Effort', x: 1, y: 0, eff: [['rbonus', 'ind', 0.5, 1], ['civ', 1]] },
    { id: 'g_con', n: 'Construction Effort', x: 1, y: 1, req: ['g_ind'], eff: [['civ', 1], ['infra', 2]] },
    { id: 'g_prod', n: 'Production Effort', x: 1, y: 2, req: ['g_con'], eff: [['mil', 2]] },
    { id: 'g_res', n: 'Research Effort', x: 1, y: 3, req: ['g_prod'], eff: [['rslot', 1]] },
    { id: 'g_pol', n: 'Political Effort', x: 2, y: 0, eff: [['idea', 'poleff', 'Political Effort', { pp: 0.25 }]] },
    { id: 'g_unity', n: 'National Unity', x: 2, y: 1, req: ['g_pol'], eff: [['stab', 0.1]] },
    { id: 'g_def', n: 'Collective Defense', x: 2, y: 2, req: ['g_unity'], eff: [['ws', 0.1], ['idea', 'coldef', 'Collective Defense', { defense: 0.05 }]] },
    { id: 'g_air', n: 'Air Effort', x: 3, y: 0, eff: [['rbonus', 'air', 0.5, 1], ['eq', 'ftr', 40]] },
    { id: 'g_navy', n: 'Naval Effort', x: 3, y: 1, req: ['g_air'], eff: [['dock', 1], ['rbonus', 'nav', 0.5, 1]] },
  ],
  GER: [
    { id: 'ger_rhine', n: 'Remilitarize the Rhineland', x: 0, y: 0, d: 35, eff: [['remil'], ['ws', 0.05], ['stab', 0.03], ['tension', 3]] },
    { id: 'ger_anschluss', n: 'Union with Austria', x: 0, y: 1, d: 35, req: ['ger_rhine'], minDate: '1938-01-01', cond: c => exists('AUS') && !G.c.AUS.faction, eff: [['event', 'ev_anschluss', 'AUS'], ['tension', 8]] },
    { id: 'ger_sudeten', n: 'Demand the Sudetenland', x: 0, y: 2, d: 35, req: ['ger_anschluss'], minDate: '1938-08-15', cond: c => exists('CZE'), eff: [['event', 'ev_munich', 'CZE'], ['tension', 8]] },
    { id: 'ger_bohemia', n: 'Protectorate of Bohemia', x: 0, y: 3, d: 35, req: ['ger_sudeten'], minDate: '1939-02-20', cond: c => exists('CZE'), eff: [['event', 'ev_bohemia', 'CZE'], ['tension', 8], ['event', 'ev_guarantee', 'UK'], ['event', 'ev_guarantee', 'FRA']] },
    { id: 'ger_memel', n: 'Reclaim Memel', x: 1, y: 3, d: 35, req: ['ger_sudeten'], minDate: '1939-03-10', cond: c => owns('LIT', 'Memel'), eff: [['event', 'ev_memel', 'LIT']] },
    { id: 'ger_danzig', n: 'Danzig or War', x: 0, y: 4, d: 35, req: ['ger_bohemia'], minDate: '1939-07-10', cond: c => exists('POL'), eff: [['wargoal', 'POL'], ['tension', 10]] },
    { id: 'ger_axis', n: 'Forge the Axis', x: 2, y: 1, d: 35, req: ['ger_rhine'], minDate: '1939-04-15', eff: [['faction', 'Axis'], ['event', 'ev_axis', 'ITA']] },
    { id: 'ger_pact', n: 'Pact with Moscow', x: 1, y: 4, d: 35, req: ['ger_bohemia'], minDate: '1939-07-20', cond: c => exists('SOV') && !atw('GER', 'SOV'), eff: [['event', 'ev_pact', 'SOV']] },
    { id: 'ger_north', n: 'Northern Operation', x: 0, y: 6, d: 35, req: ['ger_west'], minDate: '1940-04-01', cond: c => exists('NOR'), eff: [['wargoal', 'DEN'], ['wargoal', 'NOR']] },
    { id: 'ger_west', n: 'Westward Offensive', x: 1, y: 5, d: 35, req: ['ger_danzig'], minDate: '1940-01-20', eff: [['wargoal', 'HOL'], ['wargoal', 'BEL'], ['wargoal', 'FRA'], ['idea', 'sickle', 'Sickle Cut Plan', { attack: 0.15, breakthrough: 0.15, speed: 0.1 }, 160], ['ideaFor', 'FRA', 'paralysis', 'Strategic Paralysis', { defense: -0.2, attack: -0.1, org: -8 }, 150], ['ideaFor', 'BEL', 'shattered', 'Neutrality Shattered', { defense: -0.2, org: -5 }, 90], ['ideaFor', 'HOL', 'shattered', 'Neutrality Shattered', { defense: -0.2, org: -5 }, 90]] },
    { id: 'ger_tri', n: 'Tripartite Expansion', x: 2, y: 5, d: 35, req: ['ger_axis'], minDate: '1940-10-01', eff: [['event', 'ev_tripartite', 'HUN'], ['event', 'ev_tripartite', 'ROM'], ['event', 'ev_tripartite', 'BUL']] },
    { id: 'ger_balkan', n: 'Balkan Campaign', x: 2, y: 6, d: 35, req: ['ger_tri'], minDate: '1941-03-20', eff: [['wargoal', 'YUG'], ['wargoal', 'GRE']] },
    { id: 'ger_east', n: 'Eastern Campaign', x: 1, y: 6, d: 35, req: ['ger_west'], minDate: '1941-05-01', cond: c => exists('SOV'), eff: [['breaknap', 'SOV'], ['wargoal', 'SOV'], ['tension', 10], ['idea', 'surprise', 'Operational Surprise', { attack: 0.1, breakthrough: 0.1, speed: 0.1 }, 150]] },
    { id: 'ger_totalwar', n: 'Total War', x: 1, y: 7, req: ['ger_east'], cond: c => atWarAny('GER'), eff: [['idea', 'totalwar', 'Total War', { factory: 0.1, ws: 0.1, construction: 0.1 }]] },
    { id: 'ger_4yp', n: 'Four-Year Plan', x: 4, y: 0, eff: [['civ', 2], ['rbonus', 'ind', 0.5, 1], ['idea', '4yp', 'Four-Year Plan', { construction: 0.1 }]] },
    { id: 'ger_synth', n: 'Synthetic Fuel Program', x: 4, y: 1, req: ['ger_4yp'], eff: [['tech', 'synth'], ['refinery', 2]] },
    { id: 'ger_roads', n: 'National Highway Program', x: 4, y: 2, req: ['ger_4yp'], eff: [['infra', 4], ['civ', 1]] },
    { id: 'ger_inst', n: 'Research Institutes', x: 4, y: 3, req: ['ger_roads'], eff: [['rslot', 1]] },
    { id: 'ger_rearm', n: 'Rearmament', x: 5, y: 0, eff: [['mil', 2], ['rbonus', 'inf', 0.5, 1]] },
    { id: 'ger_heavy', n: 'Heavy Industry Drive', x: 5, y: 1, req: ['ger_rearm'], eff: [['mil', 3]] },
    { id: 'ger_armmin', n: 'Armaments Ministry', x: 5, y: 2, req: ['ger_heavy'], eff: [['idea', 'armmin', 'Armaments Ministry', { factory: 0.1, effCap: 0.05 }]] },
    { id: 'ger_wall', n: 'Western Fortifications', x: 6, y: 1, req: ['ger_rhine'], eff: [['fort', ['Rhineland', 'Saarland', 'Baden'], 3]] },
    { id: 'ger_panzer', n: 'Armored Doctrine', x: 7, y: 0, eff: [['rbonus', 'arm', 1, 2], ['rbonus', 'land', 0.5, 1]] },
    { id: 'ger_blitz', n: 'Combined Arms', x: 7, y: 1, req: ['ger_panzer'], eff: [['tech', 'd_man1'], ['idea', 'blitz', 'Combined Arms Training', { breakthrough: 0.05, speed: 0.05 }]] },
    { id: 'ger_officer', n: 'Officer Corps Expansion', x: 7, y: 2, req: ['ger_blitz'], eff: [['idea', 'officers', 'Officer Training', { training: -0.15, org: 3 }]] },
    { id: 'ger_air', n: 'Air Force Expansion', x: 8, y: 0, eff: [['rbonus', 'air', 0.75, 2], ['eq', 'ftr', 100]] },
    { id: 'ger_dive', n: 'Dive Bomber Program', x: 8, y: 1, req: ['ger_air'], eff: [['tech', 'cas1'], ['eq', 'cas', 100]] },
    { id: 'ger_navy', n: 'Naval Rearmament', x: 9, y: 0, eff: [['dock', 2], ['rbonus', 'nav', 0.5, 1]] },
    { id: 'ger_uboat', n: 'Submarine Arm', x: 9, y: 1, req: ['ger_navy'], eff: [['tech', 'ss2'], ['eq', 'ss', 12]] },
  ],
  SOV: [
    { id: 'sov_5y2', n: 'Second Five-Year Plan', x: 0, y: 0, eff: [['civ', 3]] },
    { id: 'sov_5y3', n: 'Third Five-Year Plan', x: 0, y: 1, req: ['sov_5y2'], eff: [['mil', 4]] },
    { id: 'sov_urals', n: 'Industrialize the Urals', x: 0, y: 2, req: ['sov_5y3'], eff: [['offmap', { civ: 4, mil: 4 }]] },
    { id: 'sov_acad', n: 'Academy of Sciences', x: 1, y: 1, req: ['sov_5y2'], eff: [['rslot', 1]] },
    { id: 'sov_purge', n: 'The Great Purge', x: 2, y: 0, eff: [['pp', 100], ['stab', 0.1], ['idea', 'purge', 'Purged Officer Corps', { attack: -0.15, defense: -0.1, org: -8 }, 2200]] },
    { id: 'sov_rehab', n: 'Rehabilitate the Officers', x: 2, y: 1, req: ['sov_purge'], minDate: '1942-03-01', eff: [['rmidea', 'purge'], ['ws', 0.05]] },
    { id: 'sov_deep', n: 'Deep Battle Theory', x: 3, y: 0, eff: [['tech', 'd_mass1'], ['rbonus', 'land', 0.5, 2]] },
    { id: 'sov_tanks', n: 'Tank Factories', x: 3, y: 1, req: ['sov_deep'], eff: [['mil', 2], ['rbonus', 'arm', 0.75, 2]] },
    { id: 'sov_fort', n: 'Fortify the Frontier', x: 4, y: 0, eff: [['fort', 'border', 2]] },
    { id: 'sov_air', n: 'Aviation Expansion', x: 5, y: 0, eff: [['rbonus', 'air', 0.75, 2], ['mil', 1]] },
    { id: 'sov_winter', n: 'Northern Security', x: 1, y: 3, d: 35, minDate: '1939-11-01', cond: c => exists('FIN') && hasFlag('SOV', 'pact'), eff: [['wargoal', 'FIN']] },
    { id: 'sov_baltic', n: 'Baltic Ultimatums', x: 2, y: 3, d: 35, minDate: '1940-05-20', cond: c => hasFlag('SOV', 'pact') && (exists('EST') || exists('LAT') || exists('LIT')), eff: [['event', 'ev_baltic', 'EST'], ['event', 'ev_baltic', 'LAT'], ['event', 'ev_baltic', 'LIT']] },
    { id: 'sov_bess', n: 'Bessarabian Demand', x: 3, y: 3, d: 35, minDate: '1940-06-10', cond: c => hasFlag('SOV', 'pact') && owns('ROM', 'Bessarabia'), eff: [['event', 'ev_bessarabia', 'ROM']] },
    { id: 'sov_motherland', n: 'Defense of the Motherland', x: 2, y: 4, cond: c => atw('SOV', 'GER'), eff: [['idea', 'motherland', 'Defense of the Motherland', { defense: 0.12, ws: 0.15, mp: 0.25 }]] },
    { id: 'sov_allies', n: 'Grand Alliance', x: 3, y: 4, cond: c => atw('SOV', 'GER') && exists('UK'), eff: [['join', 'UK']] },
  ],
  UK: [
    { id: 'uk_rearm', n: 'Rearmament', x: 0, y: 0, eff: [['mil', 2]] },
    { id: 'uk_shadow', n: 'Shadow Factories', x: 0, y: 1, req: ['uk_rearm'], eff: [['mil', 3], ['civ', 1]] },
    { id: 'uk_radar', n: 'Chain Home', x: 1, y: 0, eff: [['rbonus', 'elec', 1, 2], ['rbonus', 'aird', 0.5, 1]] },
    { id: 'uk_fighter', n: 'Fighter Command', x: 1, y: 1, req: ['uk_radar'], eff: [['rbonus', 'air', 0.75, 2], ['eq', 'ftr', 120]] },
    { id: 'uk_tizard', n: 'Scientific Mission', x: 1, y: 2, req: ['uk_fighter'], eff: [['rslot', 1]] },
    { id: 'uk_navy', n: 'Naval Estimates', x: 2, y: 0, eff: [['dock', 3]] },
    { id: 'uk_convoy', n: 'Convoy System', x: 2, y: 1, req: ['uk_navy'], eff: [['eq', 'cnv', 200], ['eq', 'dd', 12]] },
    { id: 'uk_entente', n: 'Renew the Entente', x: 3, y: 0, d: 35, minDate: '1938-06-01', eff: [['faction', 'Allies'], ['invite', 'FRA']] },
    { id: 'uk_guar', n: 'Guarantee the East', x: 3, y: 1, d: 35, minDate: '1939-03-25', cond: c => exists('POL'), eff: [['guarantee', 'POL'], ['guarantee', 'ROM'], ['guarantee', 'GRE']] },
    { id: 'uk_empire', n: 'Imperial Mobilization', x: 3, y: 2, cond: c => atWarAny('UK'), eff: [['offmap', { civ: 3, mil: 4 }], ['mp', 400000]] },
    { id: 'uk_mideast', n: 'Middle East Command', x: 4, y: 0, eff: [['fort', ['Western Desert', 'Alexandria'], 2]] },
    { id: 'uk_combops', n: 'Combined Operations', x: 4, y: 1, cond: c => atWarAny('UK'), eff: [['tech', 'landing'], ['rbonus', 'nav', 0.5, 1]] },
    { id: 'uk_atlantic', n: 'Atlantic Partnership', x: 4, y: 2, req: ['uk_combops'], eff: [['event', 'ev_lendlease', 'USA']] },
  ],
  FRA: [
    { id: 'fra_maginot', n: 'Extend the Line', x: 0, y: 0, eff: [['fort', ['French Ardennes', 'Champagne', 'Nord'], 1]] },
    { id: 'fra_tanks', n: 'Armored Divisions', x: 0, y: 1, req: ['fra_maginot'], eff: [['rbonus', 'arm', 0.75, 2], ['tech', 'd_fire1']] },
    { id: 'fra_rearm', n: 'Rearmament Plan', x: 1, y: 0, eff: [['mil', 3]] },
    { id: 'fra_air', n: 'Air Force Modernization', x: 1, y: 1, req: ['fra_rearm'], eff: [['rbonus', 'air', 0.75, 2]] },
    { id: 'fra_decent', n: 'Industrial Decentralization', x: 1, y: 2, req: ['fra_rearm'], eff: [['mil', 2], ['civ', 1]] },
    { id: 'fra_popfront', n: 'Popular Front Reforms', x: 2, y: 0, eff: [['civ', 2], ['stab', 0.1]] },
    { id: 'fra_entente', n: 'Entente Cordiale', x: 2, y: 1, d: 35, cond: c => G.factions.Allies && !G.c.FRA.faction, eff: [['join', 'UK']] },
    { id: 'fra_mobil', n: 'National Mobilization', x: 2, y: 2, cond: c => atWarAny('FRA'), eff: [['idea', 'mobil', 'National Mobilization', { ws: 0.1, mp: 0.15 }]] },
    { id: 'fra_colonial', n: 'Colonial Army', x: 3, y: 0, eff: [['mp', 150000], ['eq', 'inf', 2000]] },
    { id: 'fra_ecoles', n: 'Grandes Écoles', x: 3, y: 1, req: ['fra_colonial'], eff: [['rslot', 1]] },
    { id: 'fra_navy', n: 'Naval Program', x: 4, y: 0, eff: [['dock', 2]] },
  ],
  ITA: [
    { id: 'ita_autarky', n: 'Autarky', x: 0, y: 0, eff: [['civ', 2], ['rbonus', 'ind', 0.5, 2]] },
    { id: 'ita_north', n: 'Northern Industry', x: 0, y: 1, req: ['ita_autarky'], eff: [['mil', 3]] },
    { id: 'ita_cnr', n: 'National Research Council', x: 0, y: 2, req: ['ita_north'], eff: [['rslot', 1]] },
    { id: 'ita_albania', n: 'Albanian Protectorate', x: 1, y: 0, d: 35, minDate: '1939-03-25', cond: c => exists('ALB'), eff: [['event', 'ev_albania', 'ALB'], ['tension', 4]] },
    { id: 'ita_steel', n: 'Pact of Steel', x: 1, y: 1, d: 35, minDate: '1939-05-15', cond: c => G.factions.Axis && !G.c.ITA.faction, eff: [['join', 'GER']] },
    { id: 'ita_greece', n: 'Greek Ultimatum', x: 1, y: 2, d: 35, req: ['ita_albania'], minDate: '1940-10-15', cond: c => exists('GRE'), eff: [['wargoal', 'GRE']] },
    { id: 'ita_mare', n: 'Mare Nostrum', x: 2, y: 0, eff: [['dock', 2], ['rbonus', 'nav', 0.5, 2]] },
    { id: 'ita_libya', n: 'Fortify Libya', x: 2, y: 1, eff: [['fort', ['Tobruk', 'Cyrenaica'], 2], ['infra', 2]] },
    { id: 'ita_africa', n: 'African Command', x: 2, y: 2, cond: c => atw('ITA', 'UK'), eff: [['idea', 'africa', 'African Command', { supply: -0.15, attack: 0.05 }]] },
    { id: 'ita_alpini', n: 'Alpine Troops', x: 3, y: 0, eff: [['tech', 'mtn'], ['fort', ['Piedmont', 'Trentino'], 3]] },
    { id: 'ita_air', n: 'Regia Aeronautica', x: 3, y: 1, eff: [['rbonus', 'air', 0.75, 2], ['eq', 'ftr', 60]] },
    { id: 'ita_bayonets', n: 'Eight Million Bayonets', x: 4, y: 0, eff: [['law', 'conscription', 'extensive'], ['mp', 200000]] },
  ],
  USA: [
    { id: 'usa_newdeal', n: 'New Deal', x: 0, y: 0, eff: [['offmap', { civ: 5 }]] },
    { id: 'usa_arsenal', n: 'Arsenal of Democracy', x: 0, y: 1, req: ['usa_newdeal'], minDate: '1940-06-01', eff: [['flag', 'lendlease'], ['offmap', { mil: 4 }]] },
    { id: 'usa_rearm', n: 'Rearmament', x: 1, y: 0, eff: [['offmap', { mil: 5 }]] },
    { id: 'usa_draft', n: 'Selective Service', x: 1, y: 1, req: ['usa_rearm'], minDate: '1940-09-01', eff: [['law', 'conscription', 'limited'], ['mp', 500000]] },
    { id: 'usa_army', n: 'Expand the Army', x: 1, y: 2, req: ['usa_draft'], eff: [['offmap', { mil: 10 }]] },
    { id: 'usa_total', n: 'Victory Program', x: 1, y: 3, req: ['usa_army'], cond: c => atWarAny('USA'), eff: [['offmap', { mil: 15, civ: 10 }]] },
    { id: 'usa_navy', n: 'Two-Ocean Navy', x: 2, y: 0, eff: [['offmap', { dock: 6 }]] },
    { id: 'usa_nrdc', n: 'Defense Research Committee', x: 2, y: 1, eff: [['rslot', 1]] },
  ],
};

// ---------- Events ----------
// Sent to a country; FROM = sender. AI picks the option with the highest ai weight.
const EVENTS = {
  ev_anschluss: { t: 'Union with Germany', d: 'Berlin demands the union of our two states. Our army cannot stand alone.', o: [
    { n: 'Accept unification', ai: 90, eff: [['annexedBy', 'FROM']] }, { n: 'Resist by force', ai: 10, eff: [['wargoalFor', 'FROM']] }] },
  ev_munich: { t: 'The Sudeten Crisis', d: 'Germany demands our border districts. London and Paris urge us to accept.', o: [
    { n: 'Cede the Sudetenland', ai: 85, eff: [['cedeTo', 'FROM', ['Sudetenland (West)', 'Sudetenland (North)']], ['stab', -0.1]] }, { n: 'Refuse', ai: 15, eff: [['wargoalFor', 'FROM']] }] },
  ev_bohemia: { t: 'Ultimatum from Berlin', d: 'Without our fortified border, resistance is hopeless. Germany demands a protectorate.', o: [
    { n: 'Submit', ai: 90, eff: [['cedeTo', 'HUN', ['Ruthenia', 'Košice']], ['annexedBy', 'FROM']] }, { n: 'Fight', ai: 10, eff: [['wargoalFor', 'FROM']] }] },
  ev_memel: { t: 'The Memel Question', d: 'Germany demands the return of the Memel territory.', o: [
    { n: 'Cede Memel', ai: 90, eff: [['cedeTo', 'FROM', ['Memel']]] }, { n: 'Refuse', ai: 10, eff: [['wargoalFor', 'FROM']] }] },
  ev_guarantee: { t: 'Guarantee for Poland?', d: 'German expansion threatens Poland next. Will we pledge to defend her?', o: [
    { n: 'Guarantee Poland', ai: 100, eff: [['guarantee', 'POL']] }, { n: 'Avoid commitments', ai: 0, eff: [] }] },
  ev_pact: { t: 'An Offer from Berlin', d: 'Germany proposes a non-aggression pact with a secret protocol dividing Eastern Europe.', o: [
    { n: 'Sign the pact', ai: 90, eff: [['nap', 'FROM'], ['flag', 'pact'], ['claim', 'POL', ['Wilno', 'Nowogródek', 'Polesie', 'Volhynia', 'Tarnopol', 'Lwów', 'Białystok']]] }, { n: 'Refuse', ai: 10, eff: [] }] },
  ev_axis: { t: 'Invitation to the Axis', d: 'Germany invites us into a military alliance.', o: [{ n: 'Join', ai: 100, eff: [['join', 'FROM']] }, { n: 'Decline', ai: 0, eff: [] }] },
  ev_tripartite: { t: 'Tripartite Pact', d: 'Berlin presses us to join the Axis, promising territory and protection from Moscow.', o: [
    { n: 'Join the Axis', ai: 85, eff: [['join', 'FROM']] }, { n: 'Stay neutral', ai: 15, eff: [] }] },
  ev_baltic: { t: 'Soviet Ultimatum', d: 'Moscow demands we admit the Red Army and join the Union.', o: [
    { n: 'Accept', ai: 85, eff: [['annexedBy', 'FROM']] }, { n: 'Resist', ai: 15, eff: [['wargoalFor', 'FROM']] }] },
  ev_bessarabia: { t: 'Soviet Demands', d: 'The Soviet Union demands Bessarabia and Northern Bukovina.', o: [
    { n: 'Cede the provinces', ai: 85, eff: [['cedeTo', 'FROM', ['Bessarabia', 'Bukovina']], ['stab', -0.1]] }, { n: 'Refuse', ai: 15, eff: [['wargoalFor', 'FROM']] }] },
  ev_albania: { t: 'Italian Ultimatum', d: 'Rome demands a protectorate over our kingdom.', o: [
    { n: 'Accept', ai: 80, eff: [['annexedBy', 'FROM']] }, { n: 'Resist', ai: 20, eff: [['wargoalFor', 'FROM']] }] },
  ev_continuation: { t: 'War in the East', d: 'Germany has attacked the Soviet Union. This is our chance to recover what we lost.', o: [
    { n: 'Join the war', ai: 90, eff: [['declare', 'SOV']] }, { n: 'Stay out', ai: 10, eff: [] }] },
  ev_lendlease: { t: 'Lend-Lease', d: 'Britain asks for material aid against the Axis.', o: [{ n: 'Approve Lend-Lease', ai: 100, eff: [['flag', 'lendlease']] }, { n: 'Stay neutral', ai: 0, eff: [] }] },
  ev_infamy: { t: 'A Date Which Will Live in Infamy', d: 'News of a surprise attack in the Pacific brings America into the war.', o: [
    { n: 'To war', ai: 100, eff: [['join', 'UK'], ['declareFaction', 'GER'], ['ws', 0.5], ['law', 'economy', 'war'], ['law', 'conscription', 'extensive']] }] },
  // flavour, fired at random for the player
  ev_strike: { t: 'Labor Unrest', d: 'Strikes break out in the industrial districts.', rand: 1, o: [{ n: 'Negotiate (-25 political power)', eff: [['pp', -25]] }, { n: 'Break the strike', eff: [['stab', -0.03]] }] },
  ev_parade: { t: 'Military Parade', d: 'A display of the nation’s new weapons draws great crowds.', rand: 1, o: [{ n: 'Excellent', eff: [['ws', 0.03]] }] },
  ev_eureka: { t: 'Laboratory Breakthrough', d: 'Our engineers report an unexpected result.', rand: 1, o: [{ n: 'Fund it', eff: [['rbonus', 'ind', 0.5, 1]] }, { n: 'Give it to the army', eff: [['rbonus', 'land', 0.5, 1]] }] },
  ev_harvest: { t: 'Bumper Harvest', d: 'A good year on the farms lifts the national mood.', rand: 1, o: [{ n: 'Good news', eff: [['stab', 0.03]] }] },
};
