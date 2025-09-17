(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-AMOUNT u101)
(define-constant ERR-INVALID-SERVICE u102)
(define-constant ERR-ESCROW-FAILED u103)
(define-constant ERR-RATE-NOT-FOUND u104)
(define-constant ERR-INVALID-RECIPIENT u105)
(define-constant ERR-TRANSFER-ALREADY-EXISTS u106)
(define-constant ERR-TRANSFER-NOT-FOUND u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-FEE u110)
(define-constant ERR-INVALID-CONVERSION u111)
(define-constant ERR-TRANSFER-NOT-PENDING u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-TRANSFERS-EXCEEDED u114)
(define-constant ERR-INVALID-CITY u115)
(define-constant ERR-INVALID-CURRENCY u116)
(define-constant ERR-INVALID-STATUS u117)
(define-constant ERR-INVALID-ORACLE u118)
(define-constant ERR-INVALID-ESCROW u119)
(define-constant ERR-INVALID-TOKEN u120)

(define-data-var next-transfer-id uint u0)
(define-data-var max-transfers uint u10000)
(define-data-var transfer-fee uint u100)
(define-data-var admin principal tx-sender)
(define-data-var authority-contract (optional principal) none)
(define-data-var oracle-contract (optional principal) none)
(define-data-var escrow-contract (optional principal) none)
(define-data-var token-contract (optional principal) none)

(define-map transfers
  uint
  {
    sender: principal,
    receiver: principal,
    amount: uint,
    source-service: (string-utf8 50),
    target-service: (string-utf8 50),
    source-city: (string-utf8 50),
    target-city: (string-utf8 50),
    timestamp: uint,
    status: bool,
    converted-amount: uint,
    currency: (string-utf8 20)
  }
)

(define-map transfers-by-sender
  principal
  (list 100 uint))

(define-map transfer-updates
  uint
  {
    update-amount: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-transfer (id uint))
  (map-get? transfers id)
)

(define-read-only (get-transfer-updates (id uint))
  (map-get? transfer-updates id)
)

(define-read-only (get-transfers-by-sender (sender principal))
  (map-get? transfers-by-sender sender)
)

(define-private (validate-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-AMOUNT))
)

(define-private (validate-service (service (string-utf8 50)))
  (if (and (> (len service) u0) (<= (len service) u50))
      (ok true)
      (err ERR-INVALID-SERVICE))
)

(define-private (validate-city (city (string-utf8 50)))
  (if (and (> (len city) u0) (<= (len city) u50))
      (ok true)
      (err ERR-INVALID-CITY))
)

(define-private (validate-recipient (recipient principal))
  (if (not (is-eq recipient tx-sender))
      (ok true)
      (err ERR-INVALID-RECIPIENT))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-currency (cur (string-utf8 20)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-private (fetch-rate-from-oracle (source (string-utf8 50)) (target (string-utf8 50)))
  (ok u100)
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-oracle-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (var-set oracle-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-escrow-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (var-set escrow-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-token-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (var-set token-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-transfers (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (var-set max-transfers new-max)
    (ok true)
  )
)

(define-public (set-transfer-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-FEE))
    (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
    (var-set transfer-fee new-fee)
    (ok true)
  )
)

(define-public (initiate-transfer
  (amount uint)
  (receiver principal)
  (source-service (string-utf8 50))
  (target-service (string-utf8 50))
  (source-city (string-utf8 50))
  (target-city (string-utf8 50))
  (currency (string-utf8 20))
)
  (let (
        (next-id (var-get next-transfer-id))
        (current-max (var-get max-transfers))
        (authority (var-get authority-contract))
        (oracle (var-get oracle-contract))
        (escrow (var-get escrow-contract))
        (token (var-get token-contract))
        (rate (unwrap! (fetch-rate-from-oracle source-service target-service) (err ERR-RATE-NOT-FOUND)))
        (converted (+ amount rate))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-TRANSFERS-EXCEEDED))
    (try! (validate-amount amount))
    (try! (validate-recipient receiver))
    (try! (validate-service source-service))
    (try! (validate-service target-service))
    (try! (validate-city source-city))
    (try! (validate-city target-city))
    (try! (validate-currency currency))
    (asserts! (is-some authority) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-some oracle) (err ERR-INVALID-ORACLE))
    (asserts! (is-some escrow) (err ERR-INVALID-ESCROW))
    (asserts! (is-some token) (err ERR-INVALID-TOKEN))
    (try! (stx-transfer? (var-get transfer-fee) tx-sender (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
    (map-set transfers next-id
      {
        sender: tx-sender,
        receiver: receiver,
        amount: amount,
        source-service: source-service,
        target-service: target-service,
        source-city: source-city,
        target-city: target-city,
        timestamp: block-height,
        status: false,
        converted-amount: converted,
        currency: currency
      }
    )
    (map-set transfers-by-sender tx-sender (append (default-to (list) (map-get? transfers-by-sender tx-sender)) next-id))
    (var-set next-transfer-id (+ next-id u1))
    (print { event: "transfer-initiated", id: next-id })
    (ok next-id)
  )
)

(define-public (complete-transfer (transfer-id uint))
  (let ((transfer (map-get? transfers transfer-id)))
    (match transfer
      t
        (begin
          (asserts! (is-eq (get sender t) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (not (get status t)) (err ERR-TRANSFER-NOT-PENDING))
          (map-set transfers transfer-id
            (merge t { status: true, timestamp: block-height })
          )
          (print { event: "transfer-completed", id: transfer-id })
          (ok true)
        )
      (err ERR-TRANSFER-NOT-FOUND)
    )
  )
)

(define-public (update-transfer-amount (transfer-id uint) (new-amount uint))
  (let ((transfer (map-get? transfers transfer-id)))
    (match transfer
      t
        (begin
          (asserts! (is-eq (get sender t) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-amount new-amount))
          (map-set transfers transfer-id
            (merge t { amount: new-amount, timestamp: block-height })
          )
          (map-set transfer-updates transfer-id
            {
              update-amount: new-amount,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "transfer-updated", id: transfer-id })
          (ok true)
        )
      (err ERR-TRANSFER-NOT-FOUND)
    )
  )
)

(define-public (get-transfer-count)
  (ok (var-get next-transfer-id))
)