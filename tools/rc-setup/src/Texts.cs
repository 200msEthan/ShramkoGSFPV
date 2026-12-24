// Every word the person reads, in the four languages of the simulator. One line per text: English, Spanish, Polish, Russian.
// {0} is filled in by the program. The window takes the Windows display language, English when it is another one.

using System.Collections.Generic;
using System.Globalization;

namespace Shramko.ControllerSetup
{
    internal enum T
    {
        Title, Connect, OtherDji, Found, FoundMany, AnyController, WillChange, NothingElse, TakesTurns, StaysHere,
        Button, Again, CheckAgain, Undo, PressYes, Working, Undoing, Checking,
        Done, Already, Silent, Declined, NoAnswer, NotStarted, Unfinished, Unplugged, Busy, Restart, NoInf, Failed, FailedLeft,
        NoController, Undone, UndoneDriver, NothingToUndo, Details,
        UndoUnplugged, SetupPart, UndoPart, PartUsable, PartBusy, PartFailed, PartFailedLeft, PartUnplugged, PartPressAgain, PartPressUndo,
        OneMoreStep, WithDji, ChangingOver, DoneWithDji, WithHidden, DoneWithHidden, StayFailed, StayTakenBack, StayLeft, ServiceDescription
    }

    internal static class Texts
    {
        public static readonly string[] Languages = { "en", "es", "pl", "ru" };

        private static readonly Dictionary<T, string[]> All = new Dictionary<T, string[]>
        {
            { T.Title, new[] {
                "Shramko controller setup",
                "Shramko controller setup",
                "Shramko controller setup",
                "Shramko controller setup" } },
            { T.Connect, new[] {
                "Connect your DJI controller with its USB cable and switch it on.",
                "Conecta tu mando DJI con su cable USB y enciéndelo.",
                "Podłącz kontroler DJI kablem USB i włącz go.",
                "Подключите пульт DJI кабелем USB и включите его." } },
            { T.OtherDji, new[] {
                "A DJI device is connected, but it is not a controller this program sets up. Nothing on it will be changed.",
                "Hay un dispositivo DJI conectado, pero no es un mando que este programa configure. No se cambiará nada en él.",
                "Podłączone jest urządzenie DJI, ale nie jest to kontroler, który ten program konfiguruje. Nic w nim nie zostanie zmienione.",
                "Подключено устройство DJI, но это не пульт, который настраивает эта программа. В нём ничего не изменится." } },
            { T.Found, new[] {
                "{0} found.",
                "{0}: conectado.",
                "{0}: podłączony.",
                "{0}: подключён." } },
            { T.FoundMany, new[] {
                "DJI controllers found: {0}.",
                "Mandos DJI conectados: {0}.",
                "Podłączone kontrolery DJI: {0}.",
                "Подключено пультов DJI: {0}." } },
            { T.AnyController, new[] {
                "DJI controller",
                "Mando DJI",
                "Kontroler DJI",
                "Пульт DJI" } },
            { T.WillChange, new[] {
                "What the button does: it puts Windows' own USB driver on the controller's stick channel and installs one small part that stays on the computer.",
                "Qué hace el botón: pone el controlador USB propio de Windows en el canal de los sticks del mando e instala una pequeña parte que se queda en el ordenador.",
                "Co robi przycisk: ustawia sterownik USB z systemu Windows na kanale drążków kontrolera i instaluje jedną małą część, która zostaje na komputerze.",
                "Что делает кнопка: ставит собственный драйвер USB из Windows на канал стиков пульта и устанавливает одну маленькую часть, которая остаётся на компьютере." } },
            { T.NothingElse, new[] {
                "Nothing else on the computer or in the controller changes.",
                "Nada más cambia en el ordenador ni en el mando.",
                "Nic innego nie zmienia się ani w komputerze, ani w kontrolerze.",
                "Больше ничего не меняется ни в компьютере, ни в пульте." } },
            { T.TakesTurns, new[] {
                "DJI's programs keep working. While one of them is open, the controller belongs to it. When you close it, the simulator gets the controller back by itself. A hidden part of the DJI program can delay that.",
                "Los programas de DJI siguen funcionando. Mientras uno está abierto, el mando es suyo. Cuando lo cierras, el simulador recupera el mando solo. Una parte oculta del programa de DJI puede retrasarlo.",
                "Programy DJI działają dalej. Gdy któryś jest otwarty, kontroler należy do niego. Gdy go zamkniesz, symulator sam odzyska kontroler. Ukryta część programu DJI może to opóźnić.",
                "Программы DJI работают как раньше. Пока одна из них открыта, пульт у неё. Когда вы её закроете, симулятор сам получит пульт обратно. Скрытая часть программы DJI может это задержать." } },
            { T.StaysHere, new[] {
                "One small part of this program stays on the computer for that. \"Undo\" removes it and takes everything back. If something switches that part off (an antivirus, for example), DJI's programs do not see the controller: open this program and press the green button.",
                "Para eso, una pequeña parte de este programa se queda en el ordenador. «Deshacer» la elimina y lo deja todo como estaba. Si algo la desactiva (un antivirus, por ejemplo), los programas de DJI no ven el mando: abre este programa y pulsa el botón verde.",
                "Do tego jedna mała część tego programu zostaje na komputerze. „Cofnij” usuwa ją i przywraca wszystko. Jeśli coś ją wyłączy (na przykład antywirus), programy DJI nie zobaczą kontrolera: otwórz wtedy ten program i naciśnij zielony przycisk.",
                "Для этого на компьютере остаётся маленькая часть этой программы. «Отменить» удаляет её и возвращает всё как было. Если что-то её отключит (например, антивирус), программы DJI не увидят пульт: откройте эту программу и нажмите зелёную кнопку." } },
            { T.Button, new[] {
                "Set up my controller",
                "Configurar mi mando",
                "Skonfiguruj mój kontroler",
                "Настроить мой пульт" } },
            { T.Again, new[] {
                "Try again",
                "Intentar de nuevo",
                "Spróbuj ponownie",
                "Попробовать ещё раз" } },
            { T.CheckAgain, new[] {
                "Check again",
                "Comprobar de nuevo",
                "Sprawdź ponownie",
                "Проверить ещё раз" } },
            { T.Undo, new[] {
                "Undo",
                "Deshacer",
                "Cofnij",
                "Отменить" } },
            { T.PressYes, new[] {
                "Windows now asks for your permission. Press \"Yes\".",
                "Windows te pide permiso ahora. Pulsa «Sí».",
                "Windows prosi teraz o zgodę. Naciśnij „Tak”.",
                "Сейчас Windows спросит разрешение. Нажмите «Да»." } },
            { T.Working, new[] {
                "Setting up. Please wait and keep the controller connected.",
                "Configurando. Espera y no desconectes el mando.",
                "Trwa konfiguracja. Poczekaj i nie odłączaj kontrolera.",
                "Идёт настройка. Подождите и не отключайте пульт." } },
            { T.Undoing, new[] {
                "Taking the change back. Please wait and keep the controller connected.",
                "Deshaciendo el cambio. Espera y no desconectes el mando.",
                "Trwa cofanie zmiany. Poczekaj i nie odłączaj kontrolera.",
                "Возвращаю как было. Подождите и не отключайте пульт." } },
            { T.Checking, new[] {
                "Asking the controller for its sticks.",
                "Comprobando los sticks del mando.",
                "Sprawdzam drążki kontrolera.",
                "Проверяю стики пульта." } },
            { T.Done, new[] {
                "Done. Go back to the browser: the simulator connects by itself.",
                "Listo. Vuelve al navegador: el simulador se conecta solo.",
                "Gotowe. Wróć do przeglądarki: symulator połączy się sam.",
                "Готово. Вернитесь в браузер: симулятор подключится сам." } },
            { T.Already, new[] {
                "Your controller is already set up. Go back to the browser: the simulator connects by itself.",
                "Tu mando ya está configurado. Vuelve al navegador: el simulador se conecta solo.",
                "Twój kontroler jest już skonfigurowany. Wróć do przeglądarki: symulator połączy się sam.",
                "Ваш пульт уже настроен. Вернитесь в браузер: симулятор подключится сам." } },
            { T.Silent, new[] {
                "The setup is done, but the controller does not answer yet. Switch it on, wait until its screen has started, then press \"Check again\".",
                "La configuración está hecha, pero el mando aún no responde. Enciéndelo, espera a que arranque su pantalla y pulsa «Comprobar de nuevo».",
                "Konfiguracja jest gotowa, ale kontroler jeszcze nie odpowiada. Włącz go, poczekaj, aż uruchomi się jego ekran, i naciśnij „Sprawdź ponownie”.",
                "Настройка сделана, но пульт пока не отвечает. Включите его, подождите, пока загрузится его экран, и нажмите «Проверить ещё раз»." } },
            { T.Declined, new[] {
                "Windows was answered \"No\", so nothing was changed. Press the button again and choose \"Yes\".",
                "Se respondió «No» a Windows, así que no se ha cambiado nada. Pulsa el botón otra vez y elige «Sí».",
                "W oknie Windows wybrano „Nie”, więc nic nie zostało zmienione. Naciśnij przycisk jeszcze raz i wybierz „Tak”.",
                "В окне Windows выбрано «Нет», поэтому ничего не изменилось. Нажмите кнопку ещё раз и выберите «Да»." } },
            { T.NoAnswer, new[] {
                "Windows waited for an answer and closed its question, so nothing was changed. Press the button again and choose \"Yes\".",
                "Windows esperó una respuesta y cerró la pregunta, así que no se ha cambiado nada. Pulsa el botón otra vez y elige «Sí».",
                "Windows nie doczekał się odpowiedzi i zamknął pytanie, więc nic nie zostało zmienione. Naciśnij przycisk jeszcze raz i wybierz „Tak”.",
                "Windows не дождался ответа и закрыл вопрос, поэтому ничего не изменилось. Нажмите кнопку ещё раз и выберите «Да»." } },
            { T.NotStarted, new[] {
                "Windows did not let the setup start (error {0}). Nothing was changed. Try again.",
                "Windows no permitió iniciar la configuración (error {0}). No se ha cambiado nada. Inténtalo de nuevo.",
                "Windows nie pozwolił uruchomić konfiguracji (błąd {0}). Nic nie zostało zmienione. Spróbuj ponownie.",
                "Windows не дал запустить настройку (ошибка {0}). Ничего не изменилось. Попробуйте ещё раз." } },
            { T.Unfinished, new[] {
                "The program did not finish its work. Unplug the controller, connect it again and try again.",
                "El programa no terminó su trabajo. Desconecta el mando, conéctalo otra vez e inténtalo de nuevo.",
                "Program nie dokończył pracy. Odłącz kontroler, podłącz go ponownie i spróbuj jeszcze raz.",
                "Программа не довела работу до конца. Отключите пульт, подключите его снова и попробуйте ещё раз." } },
            { T.Unplugged, new[] {
                "The controller was disconnected in the middle. Connect it again, then press the button.",
                "El mando se desconectó a mitad del proceso. Conéctalo otra vez y pulsa el botón.",
                "Kontroler został odłączony w trakcie. Podłącz go ponownie i naciśnij przycisk.",
                "Пульт отключили посреди работы. Подключите его снова и нажмите кнопку." } },
            { T.Busy, new[] {
                "Another program is using the controller. Close the simulator's browser tab and any other program that uses the controller, then try again. Nothing was changed.",
                "Otro programa está usando el mando. Cierra la pestaña del simulador y cualquier otro programa que use el mando e inténtalo de nuevo. No se ha cambiado nada.",
                "Inny program używa kontrolera. Zamknij kartę symulatora w przeglądarce i każdy inny program, który używa kontrolera, a potem spróbuj ponownie. Nic nie zostało zmienione.",
                "Пульт занят другой программой. Закройте вкладку симулятора в браузере и другие программы, которые используют пульт, и попробуйте ещё раз. Ничего не изменилось." } },
            { T.Restart, new[] {
                "Windows needs a restart to finish. Restart the computer, connect the controller and open this program again.",
                "Windows necesita reiniciarse para terminar. Reinicia el ordenador, conecta el mando y abre este programa otra vez.",
                "Windows musi zostać uruchomiony ponownie, aby dokończyć. Uruchom komputer ponownie, podłącz kontroler i otwórz ten program jeszcze raz.",
                "Чтобы закончить, Windows нужна перезагрузка. Перезагрузите компьютер, подключите пульт и снова откройте эту программу." } },
            { T.NoInf, new[] {
                "This copy of Windows has no USB driver of its own, so the setup cannot work here. Nothing was changed.",
                "Esta copia de Windows no tiene su propio controlador USB, así que la configuración no puede funcionar aquí. No se ha cambiado nada.",
                "W tym systemie Windows brakuje jego własnego sterownika USB, więc konfiguracja nie może tu zadziałać. Nic nie zostało zmienione.",
                "В этой копии Windows нет её собственного драйвера USB, поэтому настройка здесь не сработает. Ничего не изменилось." } },
            { T.Failed, new[] {
                "Windows reported an error ({0}). The controller has the same driver as before. Try again.",
                "Windows ha dado un error ({0}). El mando tiene el mismo controlador USB que antes. Inténtalo de nuevo.",
                "Windows zgłosił błąd ({0}). Kontroler ma ten sam sterownik co wcześniej. Spróbuj ponownie.",
                "Windows сообщил об ошибке ({0}). У пульта тот же драйвер, что и раньше. Попробуйте ещё раз." } },
            { T.FailedLeft, new[] {
                "Windows reported an error ({0}), and the driver from before could not be put back. Unplug the controller, connect it again and try again.",
                "Windows ha dado un error ({0}) y no se pudo recuperar el controlador USB anterior. Desconecta el mando, conéctalo otra vez e inténtalo de nuevo.",
                "Windows zgłosił błąd ({0}) i nie udało się przywrócić poprzedniego sterownika. Odłącz kontroler, podłącz go ponownie i spróbuj jeszcze raz.",
                "Windows сообщил об ошибке ({0}), и прежний драйвер вернуть не удалось. Отключите пульт, подключите его снова и попробуйте ещё раз." } },
            { T.NoController, new[] {
                "No controller is connected any more. Connect it, then press the button.",
                "Ya no hay ningún mando conectado. Conéctalo y pulsa el botón.",
                "Kontroler nie jest już podłączony. Podłącz go i naciśnij przycisk.",
                "Пульт больше не подключён. Подключите его и нажмите кнопку." } },
            { T.Undone, new[] {
                "Taken back. Nothing of this program runs on the computer any more, and Windows chooses the controller's driver again.",
                "Deshecho. Ya no funciona nada de este programa en el ordenador, y Windows vuelve a elegir el controlador USB del mando.",
                "Cofnięto. Na komputerze nie działa już nic z tego programu, a sterownik kontrolera znów wybiera Windows.",
                "Возвращено. На компьютере больше не работает ничего из этой программы, а драйвер пульта снова выбирает Windows." } },
            { T.UndoneDriver, new[] {
                "Taken back. Nothing of this program runs on the computer any more. Windows chose this driver for the stick channel: {0}.",
                "Deshecho. Ya no funciona nada de este programa en el ordenador. Windows ha elegido este controlador USB para el canal de los sticks: {0}.",
                "Cofnięto. Na komputerze nie działa już nic z tego programu. Windows wybrał dla kanału drążków ten sterownik: {0}.",
                "Возвращено. На компьютере больше не работает ничего из этой программы. Windows выбрал для канала стиков этот драйвер: {0}." } },
            { T.NothingToUndo, new[] {
                "There is nothing to take back: this program has changed nothing on this controller.",
                "No hay nada que deshacer: este programa no ha cambiado nada en este mando.",
                "Nie ma czego cofać: ten program niczego nie zmienił w tym kontrolerze.",
                "Отменять нечего: эта программа ничего не меняла у этого пульта." } },
            { T.Details, new[] {
                "Open the log",
                "Abrir el registro",
                "Otwórz dziennik",
                "Открыть журнал" } },
            { T.UndoUnplugged, new[] {
                "The controller was disconnected in the middle. Connect it again. If \"Undo\" is still there, press it once more.",
                "El mando se desconectó a mitad del proceso. Conéctalo otra vez. Si «Deshacer» sigue ahí, púlsalo de nuevo.",
                "Kontroler został odłączony w trakcie. Podłącz go ponownie. Jeśli „Cofnij” nadal jest widoczne, naciśnij je jeszcze raz.",
                "Пульт отключили посреди работы. Подключите его снова. Если «Отменить» всё ещё видно, нажмите ещё раз." } },
            // a job that stopped between two stick channels: put together by Partly below
            { T.SetupPart, new[] {
                "The setup is only partly done. Stick channels with Windows' own USB driver: {0} of {1}.",
                "La configuración está hecha solo en parte. Canales de los sticks con el controlador USB propio de Windows: {0} de {1}.",
                "Konfiguracja jest zrobiona tylko częściowo. Kanały drążków ze sterownikiem USB z systemu Windows: {0} z {1}.",
                "Настройка сделана только частично. Каналы стиков с собственным драйвером USB из Windows: {0} из {1}." } },
            { T.UndoPart, new[] {
                "The change is only partly taken back. Stick channels taken back: {0} of {1}.",
                "El cambio está deshecho solo en parte. Canales de los sticks ya restaurados: {0} de {1}.",
                "Zmiana jest cofnięta tylko częściowo. Kanały drążków już przywrócone: {0} z {1}.",
                "Изменение отменено только частично. Каналы стиков, где уже всё как было: {0} из {1}." } },
            { T.PartUsable, new[] {
                "You can fly already: the controller gives its sticks. Go back to the browser.",
                "Ya puedes volar: el mando transmite sus sticks. Vuelve al navegador.",
                "Możesz już latać: kontroler przekazuje ruchy drążków. Wróć do przeglądarki.",
                "Летать уже можно: пульт передаёт стики. Вернитесь в браузер." } },
            { T.PartBusy, new[] {
                "The next channel is in use by another program and was left as it was. Close the simulator's browser tab and any other program that uses the controller.",
                "El siguiente canal lo está usando otro programa y se ha dejado como estaba. Cierra la pestaña del simulador y cualquier otro programa que use el mando.",
                "Następnego kanału używa inny program, więc pozostał bez zmian. Zamknij kartę symulatora w przeglądarce i każdy inny program, który używa kontrolera.",
                "Следующий канал занят другой программой и остался как был. Закройте вкладку симулятора в браузере и другие программы, которые используют пульт." } },
            { T.PartFailed, new[] {
                "At the next channel Windows reported an error ({0}). That channel has the same driver as before.",
                "En el siguiente canal Windows ha dado un error ({0}). Ese canal tiene el mismo controlador USB que antes.",
                "Przy następnym kanale Windows zgłosił błąd ({0}). Ten kanał ma ten sam sterownik co wcześniej.",
                "На следующем канале Windows сообщил об ошибке ({0}). У этого канала тот же драйвер, что и раньше." } },
            { T.PartFailedLeft, new[] {
                "At the next channel Windows reported an error ({0}), and its driver from before could not be put back. Unplug the controller and connect it again.",
                "En el siguiente canal Windows ha dado un error ({0}) y no se pudo recuperar su controlador USB anterior. Desconecta el mando y conéctalo otra vez.",
                "Przy następnym kanale Windows zgłosił błąd ({0}) i nie udało się przywrócić jego poprzedniego sterownika. Odłącz kontroler i podłącz go ponownie.",
                "На следующем канале Windows сообщил об ошибке ({0}), и его прежний драйвер вернуть не удалось. Отключите пульт и подключите его снова." } },
            { T.PartUnplugged, new[] {
                "The controller was disconnected in the middle. Connect it again.",
                "El mando se desconectó a mitad del proceso. Conéctalo otra vez.",
                "Kontroler został odłączony w trakcie. Podłącz go ponownie.",
                "Пульт отключили посреди работы. Подключите его снова." } },
            { T.PartPressAgain, new[] {
                "Press \"Try again\" to finish, or \"Undo\" to take everything back.",
                "Pulsa «Intentar de nuevo» para terminar, o «Deshacer» para volver atrás del todo.",
                "Naciśnij „Spróbuj ponownie”, aby dokończyć, albo „Cofnij”, aby cofnąć wszystko.",
                "Нажмите «Попробовать ещё раз», чтобы закончить, или «Отменить», чтобы вернуть всё как было." } },
            { T.PartPressUndo, new[] {
                "Press \"Undo\" again to take back the rest.",
                "Pulsa «Deshacer» otra vez para deshacer el resto.",
                "Naciśnij jeszcze raz „Cofnij”, aby cofnąć resztę.",
                "Нажмите «Отменить» ещё раз, чтобы вернуть остальное." } },
            { T.OneMoreStep, new[] {
                "One more step: DJI's programs do not see this controller yet. Press the button, and from then on the controller changes over by itself.",
                "Falta un paso: los programas de DJI todavía no ven este mando. Pulsa el botón y, a partir de ahí, el mando cambiará solo.",
                "Jeszcze jeden krok: programy DJI nie widzą teraz tego kontrolera. Naciśnij przycisk, a od tej pory kontroler będzie przełączał się sam.",
                "Остался один шаг: программы DJI пока не видят этот пульт. Нажмите кнопку, и дальше пульт будет переключаться сам." } },
            { T.WithDji, new[] {
                "{0} has the controller now. When you close it, the simulator gets the controller by itself. A hidden part of the DJI program can delay that.",
                "{0} tiene el mando ahora. Cuando lo cierres, el simulador recibirá el mando solo. Una parte oculta del programa de DJI puede retrasarlo.",
                "{0} ma teraz kontroler. Gdy zamkniesz ten program, symulator sam dostanie kontroler. Ukryta część programu DJI może to opóźnić.",
                "Пульт сейчас у программы {0}. Когда вы её закроете, симулятор сам получит пульт. Скрытая часть программы DJI может это задержать." } },
            { T.ChangingOver, new[] {
                "The controller is changing over to the simulator. This takes a few seconds. If a DJI program is open, close it.",
                "El mando está pasando al simulador. Tarda unos segundos. Si hay un programa de DJI abierto, ciérralo.",
                "Kontroler przełącza się na symulator. To potrwa kilka sekund. Jeśli otwarty jest program DJI, zamknij go.",
                "Пульт переключается на симулятор. Это займёт несколько секунд. Если открыта программа DJI, закройте её." } },
            { T.DoneWithDji, new[] {
                "Done. A DJI program has the controller now. When you close it, the simulator gets the controller by itself. A hidden part of the DJI program can delay that.",
                "Listo. Un programa de DJI tiene el mando ahora. Cuando lo cierres, el simulador recibirá el mando solo. Una parte oculta del programa de DJI puede retrasarlo.",
                "Gotowe. Kontroler ma teraz program DJI. Gdy go zamkniesz, symulator sam dostanie kontroler. Ukryta część programu DJI może to opóźnić.",
                "Готово. Пульт сейчас у программы DJI. Когда вы её закроете, симулятор сам получит пульт. Скрытая часть программы DJI может это задержать." } },
            { T.StayFailed, new[] {
                "Windows did not allow the small part to be installed (error {0}). Everything is as it was before. Try again.",
                "Windows no permitió instalar la pequeña parte del programa (error {0}). Todo está como antes. Inténtalo de nuevo.",
                "Windows nie pozwolił zainstalować małej części programu (błąd {0}). Wszystko jest tak jak wcześniej. Spróbuj ponownie.",
                "Windows не дал установить маленькую часть программы (ошибка {0}). Всё осталось как было. Попробуйте ещё раз." } },
            { T.WithHidden, new[] {
                "The DJI program is closed, but a hidden part of it still runs. It may be finishing an update, so the simulator waits for it and then gets the controller by itself. If that takes long and no update is running, restart the computer.",
                "El programa de DJI está cerrado, pero una parte oculta sigue en marcha. Puede estar terminando una actualización, así que el simulador la espera y después recibe el mando solo. Si tarda mucho y no hay ninguna actualización en curso, reinicia el ordenador.",
                "Program DJI jest zamknięty, ale jego ukryta część nadal działa. Może kończyć aktualizację, dlatego symulator czeka na nią, a potem sam dostanie kontroler. Jeśli trwa to długo i nie ma żadnej aktualizacji, uruchom komputer ponownie.",
                "Программа DJI закрыта, но её скрытая часть ещё работает. Возможно, она заканчивает обновление, поэтому симулятор ждёт её, а потом сам получит пульт. Если это длится долго и обновление не идёт, перезагрузите компьютер." } },
            { T.DoneWithHidden, new[] {
                "Done. The DJI program is closed, but a hidden part of it still runs. It may be finishing an update, so the simulator waits for it and then gets the controller by itself. If that takes long and no update is running, restart the computer.",
                "Listo. El programa de DJI está cerrado, pero una parte oculta sigue en marcha. Puede estar terminando una actualización, así que el simulador la espera y después recibe el mando solo. Si tarda mucho y no hay ninguna actualización en curso, reinicia el ordenador.",
                "Gotowe. Program DJI jest zamknięty, ale jego ukryta część nadal działa. Może kończyć aktualizację, dlatego symulator czeka na nią, a potem sam dostanie kontroler. Jeśli trwa to długo i nie ma żadnej aktualizacji, uruchom komputer ponownie.",
                "Готово. Программа DJI закрыта, но её скрытая часть ещё работает. Возможно, она заканчивает обновление, поэтому симулятор ждёт её, а потом сам получит пульт. Если это длится долго и обновление не идёт, перезагрузите компьютер." } },
            { T.StayTakenBack, new[] {
                "The small part of this program does not run (error {0}), so everything was taken back. DJI's programs have the controller, the simulator does not. Try again.",
                "La pequeña parte de este programa no funciona (error {0}), así que se ha deshecho todo. Los programas de DJI tienen el mando, el simulador no. Inténtalo de nuevo.",
                "Mała część tego programu nie działa (błąd {0}), więc wszystko zostało cofnięte. Kontroler mają programy DJI, a symulator nie. Spróbuj ponownie.",
                "Маленькая часть этой программы не работает (ошибка {0}), поэтому всё возвращено как было. Пульт у программ DJI, у симулятора его нет. Попробуйте ещё раз." } },
            { T.StayLeft, new[] {
                "The small part of this program could not be removed from the computer (error {0}). Restart the computer, open this program and press \"Undo\" again.",
                "No se pudo eliminar del ordenador la pequeña parte de este programa (error {0}). Reinicia el ordenador, abre este programa y pulsa «Deshacer» otra vez.",
                "Nie udało się usunąć z komputera małej części tego programu (błąd {0}). Uruchom komputer ponownie, otwórz ten program i naciśnij jeszcze raz „Cofnij”.",
                "Не удалось удалить с компьютера маленькую часть этой программы (ошибка {0}). Перезагрузите компьютер, откройте эту программу и ещё раз нажмите «Отменить»." } },
            { T.ServiceDescription, new[] {
                "Lets DJI's programs and the ShramkoGSFPV simulator take turns with the controller. \"Undo\" in Shramko controller setup removes it.",
                "Permite que los programas de DJI y el simulador ShramkoGSFPV se turnen con el mando. «Deshacer» en Shramko controller setup lo elimina.",
                "Pozwala programom DJI i symulatorowi ShramkoGSFPV używać kontrolera na zmianę. „Cofnij” w Shramko controller setup usuwa tę usługę.",
                "Позволяет программам DJI и симулятору ShramkoGSFPV пользоваться пультом по очереди. Удаляется кнопкой «Отменить» в Shramko controller setup." } }
        };

        private static int language = Of(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName);

        private static int Of(string code)
        {
            int i = System.Array.IndexOf(Languages, code);
            return i < 0 ? 0 : i;
        }

        public static void Use(string code) { language = Of(code); }

        public static string Get(T t) { return All[t][language]; }

        public static string Get(T t, params object[] values) { return string.Format(CultureInfo.CurrentCulture, All[t][language], values); }

        /// <summary>What was changed and what was not, why it stopped, what to close or connect, and the button that finishes or undoes it.</summary>
        public static string Partly(Part p, string code)
        {
            string s = p.Usable ? Get(T.PartUsable) + "\r\n\r\n" : "";
            s += Get(p.Undo ? T.UndoPart : T.SetupPart, p.Done, p.Of) + " ";
            switch (p.Why)
            {
                case Outcome.Restart: return s + Get(T.Restart); // nothing to press before the restart
                case Outcome.Busy: s += Get(T.PartBusy); break;
                case Outcome.Unplugged: s += Get(T.PartUnplugged); break;
                case Outcome.Failed: s += Get(T.PartFailed, code); break;
                default: s += Get(T.PartFailedLeft, code); break;
            }
            return s + " " + Get(p.Undo ? T.PartPressUndo : T.PartPressAgain);
        }

        /// <summary>For the tests: every text in every language.</summary>
        public static string In(T t, int languageIndex) { return All[t][languageIndex]; }
    }
}
