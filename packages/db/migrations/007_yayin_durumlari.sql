-- Çift yayın penceresini kapatan iki yayın durumu (publication.status düz metindir; CHECK/enum yok).
--   publishing  : Instagram'a "yayınla" çağrısı yapılmak üzere atomik olarak sahiplenildi. platform_post_id boşken bu durumda
--                 yeniden çalışan iş YAYINLAMAYI TEKRARLAMAZ (belirsiz): needs_check'e geçer.
--   needs_check : Yayının Instagram'da gerçekleşip gerçekleşmediği belirsiz. Kullanıcı kontrol eder:
--                 npm run yayin -- --kontrol <id> --post <postId> --onayliyorum   (yayınlanmış say)
--                 npm run yayin -- --kontrol <id> --basarisiz --onayliyorum        (yayınlanmadı say)
COMMENT ON COLUMN publication.status IS 'scheduled|processing|publishing|published|failed|expired|held|manual_pending|needs_check';
