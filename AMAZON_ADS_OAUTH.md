# Amazon Ads OAuth

本番接続先は既存の Supabase プロジェクト `happysugar-oem`、プロジェクト ref は `osldblrpjmcpmxmucqwo`。

## 初回設定

1. Amazon Developer の `Happysugar Ads Manager` の「許可された返信URL」に `https://osldblrpjmcpmxmucqwo.supabase.co/functions/v1/amazon-ads-oauth/callback` を登録する。
2. [Edge Function Secrets](https://supabase.com/dashboard/project/osldblrpjmcpmxmucqwo/functions/secrets) に `AMAZON_ADS_CLIENT_ID` と `AMAZON_ADS_CLIENT_SECRET` を登録する。値は Amazon Developer から直接入力する。
3. [Amazon管理アプリ](https://happysugar-system.github.io/happysugar-amazon-manager/) に既存の管理者アカウントでログインし、上部の「Amazon広告の店舗連携」を開く。[店舗連携画面の直接URL](https://happysugar-system.github.io/happysugar-amazon-manager/ads.html) からもログインできる。
4. Akaaka、HAPPY SUGAR、Sunny Glow を1店舗ずつ処理する。「Amazonで認証」からAmazonを開いて同意し、店舗連携画面で「候補を更新」を押す。店舗名とプロファイルIDを照合し、「店舗に保存」を押す。3店舗に権限があるAmazonユーザーなら、各店舗で同じユーザーを使える。権限が店舗ごとに分かれている場合は、対象店舗のAmazonユーザーで同意する。

## 保存とアクセス

- 認証の開始、候補の閲覧、紐づけは、Supabase Auth と既存の `staff_profiles` で確認した有効な管理者に限る。
- コールバックは PKCE S256、期限付きで使い切りの state、認証を開始したブラウザーに結びつける HttpOnly Cookie を検証する。Amazon の認可コードは Edge Function 内で交換する。
- 日本の広告プロファイルを候補として表示する。広告プロファイルIDは文字列として保持する。同じプロファイルを複数店舗に紐づける操作はDBが拒否する。SP-API側の `amazon_accounts.enabled` は既存処理のための設定なので、広告連携の有効判定には使わない。
- リフレッシュトークンは Supabase Vault に暗号化して保存し、アクセストークンはプロファイル取得の間だけ保持する。候補の有効期限は30分。期限切れ候補とそのVaultエントリーは次の認証開始時に削除する。
- 本番で既存と異なるオリジンに店舗連携画面を置く場合は、Edge Function の `allowedOrigins` に正確なオリジンを設定してから再デプロイする。

## 構成

- `supabase/migrations/20261211110918_amazon_ads_oauth.sql` は既存プロジェクトに適用済み。
- Edge Function `amazon-ads-oauth` は既存プロジェクトにデプロイ済み。ゲートウェイのJWTチェックをこの関数のみ無効にし、コールバックは state と Cookie、管理操作は関数内で JWT と権限を検証する。
- 広告キャンペーンの取得・更新、アクセストークンの定期更新は今後の連携工程。
