# fanza-dlsite-total-amount

> **ご利用の前に**
> - 利用は自己責任でお願いします。
> - FANZAは、同人作品のみの集計はできません。購入履歴に載っているもの（動画・電子書籍・ゲームなど）をすべて合計します。

DLsiteとFANZA(DMM)の購入履歴から累計購入金額を集計し、まとめてツイートできるTampermonkeyスクリプトです。

```
私の累計購入金額
DLsite：123,456円（100作品）
FANZA(DMM)：234,567円（50件）
合計：358,023円
#DLSiteFANZA購入金額
```

## 導入

1. Chromeに[Tampermonkey](https://www.tampermonkey.net/)を入れる
2. `chrome://extensions` でTampermonkeyの「詳細」を開き、「ユーザー スクリプトを許可する」をオンにする
3. 下のリンクをクリックし、開いた画面で「インストール」を押す

### **[▶ クリックしてインストール](https://raw.githubusercontent.com/az1yma/fanza-dlsite-total-amount/main/fanza-dlsite-total-amount.user.js)**

コードが表示されるだけでインストール画面が出ない場合は、1と2を確認してからページを開き直してください。

## 使い方

1. ログインした状態で [DLsiteの購入履歴](https://www.dlsite.com/maniax/mypage/userbuy) を開き、右下のパネルの「DLsiteを集計」を押す
2. [FANZAの購入履歴](https://payment.dmm.co.jp/history/) を開き、「FANZA(DMM)を集計」を押す
3. 「ツイート」を押すと投稿画面が開く（文面はパネルで編集でき、自動では投稿されません）

片方だけでも使えます。集計結果はTampermonkey内にだけ保存され、「結果を消去」で消せます。

## 注意

- 同人作品だけでなく、購入履歴に載っているものをすべて合計します
- FANZA(DMM)の件数は、作品数ではなく決済の件数です
- ポイントのチャージが履歴に載っている場合、そのポイントでの購入と二重に数える可能性があります
- 円以外で表示された金額は合計に含めず、件数を警告に表示します
- 履歴のページ数・月数の分だけ、0.5秒以上の間隔を空けてリクエストします
- 非公式のスクリプトです。サイトの構造が変わると動かなくなることがあります

## 参考にしたもの

- [darekasan/dlsite-userbuy](https://github.com/darekasan/dlsite-userbuy)
- [ekuinox/fanza-total-spending-extension](https://github.com/ekuinox/fanza-total-spending-extension)（Apache-2.0）

## ライセンス

Copyright 2026 az1yma

[MIT No Attribution (MIT-0)](LICENSE)

著作権表示なしで、自由に利用・改変・再配布できます。無保証です。
