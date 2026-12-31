
// Lancement : fond vert, la perle part du bas et trace le « p » de Pearl List dès que l'app est à l'écran, pendant que l'app se charge
// dessous (animation confiée au système : le chargement ne la saccade pas). L'app apparaît dès que le dessin est fini
// (1,7 s) et son premier écran prêt. Toucher l'écran passe l'ouverture. Animations réduites sur le téléphone : le « p »
// se trace aussi, sans zoom ni saut des aliments. Ajouté par plugins/withLancementAnime.js.
final class LancementAnime: UIViewController {
  private static var actuel: UIWindow?

  private let fond = UIColor(red: 215 / 255, green: 242 / 255, blue: 92 / 255, alpha: 1)
  private let encre = UIColor(red: 20 / 255, green: 22 / 255, blue: 11 / 255, alpha: 1)
  private let vert = UIColor(red: 0, green: 166 / 255, blue: 134 / 255, alpha: 1)

  // Déroulé (s).
  // Perle immobile en bas, rien de tracé : le système fond son image de lancement dans l'app pendant ce temps, et
  // cachait le départ de la perle.
  private let attente = 0.35
  private let trace = 0.65
  private let bond = 0.16
  private let fin = 0.95
  private let tenue = 0.4 // le « p » terminé reste à l'écran avant l'app
  private let attenteMax = 12.0

  // Aliments : image, départ (s), place depuis le centre de l'anneau (part de la largeur libre et du rayon).
  private let aliments: [(String, Double, CGFloat, CGFloat)] = [
    ("OuvertureCarotte", 0.12, -1.42, 1.1),
    ("OuvertureTomate", 0.25, -1.12, -0.98),
    ("OuvertureHaltere", 0.36, 0.12, -1.5),
    ("OuvertureAvocat", 0.47, 1.22, -0.72),
    ("OuvertureAubergine", 0.58, 1.12, 0.92),
  ]

  private let logo = UIView()
  private let perle = CALayer()
  private var dessine = false
  private var dessinFini = false
  private var appPrete = false
  private var partie = false

  static func montrer(dans scene: UIWindowScene) {
    guard actuel == nil else { return }
    let fenetre = UIWindow(windowScene: scene)
    fenetre.windowLevel = .normal + 1
    fenetre.rootViewController = LancementAnime()
    fenetre.accessibilityElementsHidden = true
    fenetre.isHidden = false
    actuel = fenetre
    fenetre.layoutIfNeeded()
    // Première image envoyée tout de suite, avant le chargement de l'app.
    CATransaction.flush()
  }

  override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = fond
    view.semanticContentAttribute = .forceLeftToRight
    view.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(partir)))
    logo.isUserInteractionEnabled = false
    view.addSubview(logo)
    NotificationCenter.default.addObserver(
      self, selector: #selector(premierEcran), name: Notification.Name("RCTContentDidAppearNotification"), object: nil)
    DispatchQueue.main.asyncAfter(deadline: .now() + attente + fin + tenue) { [weak self] in
      self?.dessinFini = true
      self?.partirSiPret()
    }
    // Filet : l'ouverture ne reste jamais à l'écran, même si l'app ne signale rien.
    DispatchQueue.main.asyncAfter(deadline: .now() + attenteMax) { [weak self] in self?.partir() }
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    logo.center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
    guard !dessine, !view.bounds.isEmpty else { return }
    dessine = true
    dessiner(calme: UIAccessibility.isReduceMotionEnabled)
  }

  // Logo : carré de 1024, centre de l'anneau en (541, 392), rayon 283, trait 138.
  private func dessiner(calme: Bool) {
    let taille = view.bounds.size
    let k = min(taille.width, taille.height, 520) / 1024
    let rayon = 283 * k
    let trait = 138 * k
    let milieu = rayon - trait / 2
    let pied = 488 * k
    let bout = 81 * k
    let centre = CGPoint(x: 29 * k, y: -120 * k)
    let debut = CACurrentMediaTime() + attente

    let cadre = CALayer()
    cadre.position = centre
    logo.layer.addSublayer(cadre)

    let largeur = min(64, rayon * 0.56)
    let libre = min(taille.width / 2 - largeur * 0.6, rayon * 1.42) / 1.42
    for (nom, instant, x, y) in aliments {
      guard let image = UIImage(named: nom)?.cgImage else { continue }
      let calque = CALayer()
      calque.contents = image
      calque.contentsGravity = .resizeAspect
      calque.bounds = CGRect(x: 0, y: 0, width: largeur, height: largeur)
      calque.position = CGPoint(x: x * libre, y: y * rayon)
      calque.transform = CATransform3DMakeRotation(-8 * .pi / 180, 0, 0, 1)
      cadre.addSublayer(calque)
      let t = debut + instant
      ajouter(calque, "opacity", [0, 1], [0, 1], calme ? 0.25 : 0.06, t)
      if calme { continue }
      ajouter(calque, "transform.scale", [0.2, 1.2, 1], [0, 0.58, 1], 0.26, t)
      ajouter(calque, "transform.rotation.z", [-50 * CGFloat.pi / 180, -8 * CGFloat.pi / 180], [0, 1], 0.26, t)
      let y0 = calque.position.y
      ajouter(calque, "position.y", [y0 + rayon * 0.3, y0 - rayon * 0.12, y0], [0, 0.58, 1], 0.26, t)
    }

    // Le trait : montant, trois quarts d'anneau, petit retour.
    let chemin = UIBezierPath()
    chemin.move(to: CGPoint(x: -milieu, y: pied))
    chemin.addLine(to: CGPoint(x: -milieu, y: 0))
    chemin.addArc(withCenter: .zero, radius: milieu, startAngle: .pi, endAngle: 2.5 * .pi, clockwise: true)
    chemin.addLine(to: CGPoint(x: -bout, y: milieu))
    let ligne = CAShapeLayer()
    ligne.path = chemin.cgPath
    ligne.strokeColor = encre.cgColor
    ligne.fillColor = nil
    ligne.lineWidth = trait
    ligne.lineCap = .butt
    ligne.lineJoin = .round
    // Pied taillé en biais.
    let coupe = UIBezierPath()
    coupe.move(to: CGPoint(x: -rayon * 2, y: -rayon * 2))
    coupe.addLine(to: CGPoint(x: rayon * 2, y: -rayon * 2))
    coupe.addLine(to: CGPoint(x: rayon * 2, y: pied - 56 * k))
    coupe.addLine(to: CGPoint(x: -rayon + trait, y: pied - 56 * k))
    coupe.addLine(to: CGPoint(x: -rayon, y: pied))
    coupe.addLine(to: CGPoint(x: -rayon * 2, y: pied))
    coupe.close()
    let masque = CAShapeLayer()
    masque.path = coupe.cgPath
    ligne.mask = masque
    cadre.addSublayer(ligne)

    // La perle mène le trait, puis bondit au centre.
    let d = 186 * k
    perle.bounds = CGRect(x: 0, y: 0, width: d, height: d)
    perle.cornerRadius = d / 2
    perle.backgroundColor = vert.cgColor
    cadre.addSublayer(perle)

    let allure = CAMediaTimingFunction(controlPoints: 0.35, 0.35, 0.55, 1)
    let encrage = CABasicAnimation(keyPath: "strokeEnd")
    encrage.fromValue = 0
    encrage.toValue = 1
    lancer(encrage, sur: ligne, duree: trace, a: debut, allure: allure)
    let course = CAKeyframeAnimation(keyPath: "position")
    course.path = chemin.cgPath
    course.calculationMode = .paced
    lancer(course, sur: perle, duree: trace, a: debut, allure: allure)
    let retour = CABasicAnimation(keyPath: "position")
    retour.fromValue = NSValue(cgPoint: CGPoint(x: -bout, y: milieu))
    retour.toValue = NSValue(cgPoint: .zero)
    let saut = debut + trace
    // Sans tenue avant son départ : elle masquerait la course. Ensuite la perle est à sa place, au centre.
    retour.beginTime = saut
    retour.duration = bond
    retour.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
    perle.add(retour, forKey: "retour")
    let total = trace + bond + 0.2
    let ici = { (s: Double) in NSNumber(value: s / total) }
    let rebond = CAKeyframeAnimation(keyPath: "transform.scale")
    rebond.values = [1, 0.8, 0.8, 1.35, 1, 0.84, 1.08, 1]
    let p = trace
    rebond.keyTimes = [
      0, ici(0.05), ici(p), ici(p + bond / 2), ici(p + bond), ici(p + bond + 0.06), ici(p + bond + 0.13), 1,
    ]
    lancer(rebond, sur: perle, duree: total, a: debut, allure: CAMediaTimingFunction(name: .linear))
    if calme { return }
    // Dessin fini : la perle respire jusqu'à l'arrivée de l'app.
    let souffle = CABasicAnimation(keyPath: "transform.scale")
    souffle.fromValue = 1
    souffle.toValue = 1.12
    souffle.beginTime = debut + fin
    souffle.duration = 0.55
    souffle.autoreverses = true
    souffle.repeatCount = .infinity
    souffle.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
    perle.add(souffle, forKey: "souffle")
  }

  private func ajouter(
    _ calque: CALayer, _ cle: String, _ valeurs: [CGFloat], _ temps: [NSNumber], _ duree: Double, _ a: Double
  ) {
    let animation = CAKeyframeAnimation(keyPath: cle)
    animation.values = valeurs
    animation.keyTimes = temps
    lancer(animation, sur: calque, duree: duree, a: a, allure: CAMediaTimingFunction(name: .linear))
  }

  private func lancer(
    _ animation: CAAnimation, sur calque: CALayer, duree: Double, a debut: Double, allure: CAMediaTimingFunction
  ) {
    animation.beginTime = debut
    animation.duration = duree
    animation.timingFunction = allure
    animation.fillMode = .backwards
    calque.add(animation, forKey: nil)
  }

  @objc private func premierEcran() {
    DispatchQueue.main.async { [weak self] in
      self?.appPrete = true
      self?.partirSiPret()
    }
  }

  private func partirSiPret() {
    if dessinFini && appPrete { partir() }
  }

  @objc private func partir() {
    guard !partie else { return }
    partie = true
    NotificationCenter.default.removeObserver(self)
    view.window?.isUserInteractionEnabled = false
    UIView.animate(
      withDuration: 0.18, delay: 0, options: .curveEaseOut,
      animations: {
        self.view.alpha = 0
        if !UIAccessibility.isReduceMotionEnabled { self.logo.transform = CGAffineTransform(scaleX: 1.18, y: 1.18) }
      },
      completion: { _ in
        LancementAnime.actuel?.isHidden = true
        LancementAnime.actuel = nil
      })
  }
}
