import { BaseScraper } from "./base";
import { AsmotoonScraper } from "./asmotoon";
import { AsuraScanScraper } from "./asurascan";
import { AthreaScansScraper } from "./athreascans";
import { BaeToonScraper } from "./baetoon";
import { DankeScraper } from "./danke";
import { DemonicscansScraper } from "./demonicscans";
import { DivaScansScraper } from "./divascans";
import { DrakeScansScraper } from "./drakescans";
import { DynastyScansScraper } from "./dynastyscans";
import { ElfToonScraper } from "./elftoon";
import { EvaScansScraper } from "./evascans";
import { FlameComicsScraper } from "./flamecomics";
import { GDScansScraper } from "./gdscans";
import { HachirumiScraper } from "./hachirumi";
import { HiveToonScraper } from "./hivetoons";
import { KappaBeastScraper } from "./kappabeast";
import { KaynScansScraper } from "./kaynscans";
import { KsgroupscansScraper } from "./ksgroupscans";
import { KuramangaScraper } from "./kuramanga";
import { LagoonScansScraper } from "./lagoonscans";
import { LHTranslationScraper } from "./lhtranslation";
import { LuminareScraper } from "./luminare";
import { MadaraScansScraper } from "./madarascans";
import { MangaDexScraper } from "./mangadex";
import { MangagoScraper } from "./mangago";
import { MangaKScraper } from "./mangak";
import { MangaKatanaScraper } from "./mangakatana";
import { MangaReadScraper } from "./mangaread";
import { MangasushiScraper } from "./mangasushi";
import { MangataroScraper } from "./mangataro";
import { ManhuaPlusScraper } from "./manhuaplus";
import { ManhuausScraper } from "./manhuaus";
import { MgekoScraper } from "./mgeko";
import { MKissaScraper } from "./mkissa";
import { NyxScansScraper } from "./nyxscans";
import { OrionScansScraper } from "./orionscans";
import { PhiliascansScraper } from "./philiascans";
import { ProjectSukiScraper } from "./projectsuki";
import { QiScansScraper } from "./qiscans";
import { RdscansScraper } from "./rdscans";
import { ReiMangaScraper } from "./reimanga";
import { RinkoComicsScraper } from "./rinkocomics";
import { RitharscansScraper } from "./ritharscans";
import { RokariComicsScraper } from "./rokaricomics";
import { RoliaScanScraper } from "./roliascan";
import { SanaScansScraper } from "./sanascans";
import { ScytheScansScraper } from "./scythescans";
import { SirenScansScraper } from "./sirenscans";
import { SpiderScansScraper } from "./spiderscans";
import { StonescapeScraper } from "./stonescape";
import { SwarmScraper } from "./swarm";
import { TCBScansScraper } from "./tcbscans";
import { ThunderscansScraper } from "./thunderscans";
import { TopManhuaScraper } from "./topmanhua";
import { ValirScansScraper } from "./valirscans";
import { VioletscansScraper } from "./violetscans";
import { WebtoonScraper } from "./webtoon";
import { WeebCentralScraper } from "./weebcentral";
import { WritersScansScraper } from "./writerscans";
import { XComicScraper } from "./xcomic";
import { YakshacomicsScraper } from "./yakshacomics";
import { SourceInfo } from "@/types";

const scrapers: BaseScraper[] = [
  new AsmotoonScraper(),
  new AsuraScanScraper(),
  new AthreaScansScraper(),
  new BaeToonScraper(),
  new DankeScraper(),
  new DemonicscansScraper(),
  new DivaScansScraper(),
  new DrakeScansScraper(),
  new DynastyScansScraper(),
  new ElfToonScraper(),
  new EvaScansScraper(),
  new FlameComicsScraper(),
  new GDScansScraper(),
  new HachirumiScraper(),
  new HiveToonScraper(),
  new KappaBeastScraper(),
  new KaynScansScraper(),
  new KsgroupscansScraper(),
  new KuramangaScraper(),
  new LagoonScansScraper(),
  new LHTranslationScraper(),
  new LuminareScraper(),
  new MadaraScansScraper(),
  new MangaDexScraper(),
  new MangagoScraper(),
  new MangaKScraper(),
  new MangaKatanaScraper(),
  new MangaReadScraper(),
  new MangasushiScraper(),
  new MangataroScraper(),
  new ManhuaPlusScraper(),
  new ManhuausScraper(),
  new MgekoScraper(),
  new MKissaScraper(),
  new NyxScansScraper(),
  new OrionScansScraper(),
  new PhiliascansScraper(),
  new ProjectSukiScraper(),
  new QiScansScraper(),
  new RdscansScraper(),
  new ReiMangaScraper(),
  new RinkoComicsScraper(),
  new RitharscansScraper(),
  new RokariComicsScraper(),
  new RoliaScanScraper(),
  new SanaScansScraper(),
  new ScytheScansScraper(),
  new SirenScansScraper(),
  new SpiderScansScraper(),
  new StonescapeScraper(),
  new SwarmScraper(),
  new TCBScansScraper(),
  new ThunderscansScraper(),
  new TopManhuaScraper(),
  new ValirScansScraper(),
  new VioletscansScraper(),
  new WebtoonScraper(),
  new WeebCentralScraper(),
  new WritersScansScraper(),
  new XComicScraper(),
  new YakshacomicsScraper(),
];

export function getScraper(url: string): BaseScraper | null {
  return scrapers.find((scraper) => scraper.canHandle(url)) || null;
}

export function getScraperByName(name: string): BaseScraper | null {
  const key = name.trim().toLowerCase();
  return (
    scrapers.find(
      (scraper) =>
        scraper.getId() === key || scraper.getName().toLowerCase() === key,
    ) || null
  );
}

export function getAllScrapers(): BaseScraper[] {
  return scrapers;
}

export function getClientOnlyScrapers(): BaseScraper[] {
  return scrapers.filter((scraper) => scraper.isClientOnly());
}

export function getAllSourceInfo(): SourceInfo[] {
  return scrapers.map((scraper) => ({
    id: scraper.getId(),
    name: scraper.getName(),
    baseUrl: scraper.getBaseUrl(),
    description: scraper.getDescription(),
    clientOnly: scraper.isClientOnly(),
    type: scraper.getType(),
  }));
}

export {
  BaseScraper,
  AsmotoonScraper,
  AsuraScanScraper,
  AthreaScansScraper,
  BaeToonScraper,
  DankeScraper,
  DemonicscansScraper,
  DivaScansScraper,
  DrakeScansScraper,
  DynastyScansScraper,
  ElfToonScraper,
  EvaScansScraper,
  FlameComicsScraper,
  GDScansScraper,
  HachirumiScraper,
  HiveToonScraper,
  KappaBeastScraper,
  KaynScansScraper,
  KsgroupscansScraper,
  KuramangaScraper,
  LagoonScansScraper,
  LHTranslationScraper,
  LuminareScraper,
  MadaraScansScraper,
  MangaDexScraper,
  MangagoScraper,
  MangaKScraper,
  MangaKatanaScraper,
  MangaReadScraper,
  MangasushiScraper,
  MangataroScraper,
  ManhuaPlusScraper,
  ManhuausScraper,
  MgekoScraper,
  MKissaScraper,
  NyxScansScraper,
  OrionScansScraper,
  PhiliascansScraper,
  ProjectSukiScraper,
  QiScansScraper,
  RdscansScraper,
  ReiMangaScraper,
  RinkoComicsScraper,
  RitharscansScraper,
  RokariComicsScraper,
  RoliaScanScraper,
  SanaScansScraper,
  ScytheScansScraper,
  SirenScansScraper,
  SpiderScansScraper,
  StonescapeScraper,
  SwarmScraper,
  TCBScansScraper,
  ThunderscansScraper,
  TopManhuaScraper,
  ValirScansScraper,
  VioletscansScraper,
  WebtoonScraper,
  WeebCentralScraper,
  WritersScansScraper,
  XComicScraper,
  YakshacomicsScraper,
};
