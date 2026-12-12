import { PythonHelp } from "../components/python/PythonHelp";

/** The help of Python in the Carnet on its own page (#/python/aide): readable on the phone, Ctrl+K « aide python ». */
export function PythonHelpPage() {
  return (
    <div className="page python-aide-page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Aide Python</h1>
          <p className="discret petit">
            Ce que fait <code>carnet</code>, comment démarrer, et la documentation des autres modules. <a href="#/python">Retour aux scripts</a>
          </p>
        </div>
      </header>
      <section className="carte">
        <PythonHelp />
      </section>
    </div>
  );
}
