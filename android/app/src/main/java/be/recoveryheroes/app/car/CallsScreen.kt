package be.recoveryheroes.app.car

import android.os.Handler
import android.os.Looper
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.MessageTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import be.recoveryheroes.app.CallModel
import be.recoveryheroes.app.Http
import be.recoveryheroes.app.Pending
import be.recoveryheroes.app.R
import java.util.concurrent.Executors

/** Start screen: open calls and active help, refreshed every 15 s while visible. */
class CallsScreen(ctx: CarContext) : Screen(ctx) {
    private enum class State { LOADING, OK, LOGIN, OFFLINE }

    private var state = State.LOADING
    private var data = Pending(emptyList(), emptyList())
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var running = false

    private val tick = object : Runnable {
        override fun run() {
            if (!running) return
            io.execute {
                val (s, d) = try {
                    val r = Http.request(carContext, "GET", "/api/hero/pending")
                    when {
                        r.code == 200 -> State.OK to CallModel.parse(r.body)
                        r.code == 401 || r.code == 403 -> State.LOGIN to Pending(emptyList(), emptyList())
                        else -> State.OFFLINE to data
                    }
                } catch (e: Exception) {
                    State.OFFLINE to data
                }
                main.post { state = s; data = d; invalidate() }
            }
            main.postDelayed(this, 15_000)
        }
    }

    init {
        lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStart(owner: LifecycleOwner) { running = true; main.post(tick) }
            override fun onStop(owner: LifecycleOwner) { running = false; main.removeCallbacks(tick) }
            override fun onDestroy(owner: LifecycleOwner) { io.shutdown() }
        })
    }

    override fun onGetTemplate(): Template {
        val title = carContext.getString(R.string.car_calls_title)
        if (state == State.LOADING) return ListTemplate.Builder().setTitle(title).setLoading(true).build()
        if (state == State.LOGIN) return message(R.string.car_login, title)
        if (state == State.OFFLINE && data.calls.isEmpty() && data.active.isEmpty()) return message(R.string.car_offline, title)

        val list = ItemList.Builder()
        for (a in data.active) {
            list.addItem(Row.Builder()
                .setTitle(carContext.getString(R.string.car_active_title))
                .addText(a.status)
                .setOnClickListener { screenManager.push(ActiveScreen(carContext, a)) }
                .build())
        }
        for (c in data.calls) {
            list.addItem(Row.Builder()
                .setTitle(carContext.getString(R.string.car_distance, CallModel.distanceLabel(c.distanceKm)))
                .addText(c.vehicle ?: "")
                .setOnClickListener { screenManager.push(CallDetailScreen(carContext, c)) }
                .build())
        }
        if (data.calls.isEmpty() && data.active.isEmpty()) list.setNoItemsMessage(carContext.getString(R.string.car_none))
        return ListTemplate.Builder().setTitle(title).setSingleList(list.build()).build()
    }

    private fun message(res: Int, title: String): Template =
        MessageTemplate.Builder(carContext.getString(res)).setTitle(title).setHeaderAction(Action.APP_ICON).build()
}
