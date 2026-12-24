package be.recoveryheroes.app.car

import android.content.Intent
import androidx.car.app.Screen
import androidx.car.app.Session

class HeroSession : Session() {
    override fun onCreateScreen(intent: Intent): Screen = CallsScreen(carContext)
}
